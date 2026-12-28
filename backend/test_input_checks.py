import unittest
import os
import tempfile
from io import BytesIO

from PIL import Image, ImageDraw, ImageFilter

from evaluation import high_risk_recall
from model import NotSkinImage, image_quality_warnings, validate_skin_image

# Keep Flask's test database isolated from the user's real DaSense data.
_test_data = tempfile.TemporaryDirectory()
os.environ["DASENSE_DATA"] = _test_data.name
import model

model.load_classifier = lambda: object()
from app import app as flask_app


class InputCheckTests(unittest.TestCase):
    def test_skin_tone_image_passes_gate(self):
        validate_skin_image(Image.new("RGB", (256, 256), (206, 160, 132)))

    def test_dark_skin_tone_image_passes_gate(self):
        validate_skin_image(Image.new("RGB", (256, 256), (90, 65, 52)))

    def test_non_skin_colors_are_rejected(self):
        for color in ((30, 100, 210), (245, 245, 245), (120, 120, 120)):
            with self.subTest(color=color), self.assertRaises(NotSkinImage):
                validate_skin_image(Image.new("RGB", (256, 256), color))

    def test_quality_warnings_flag_dark_and_blurry_images(self):
        dark = Image.new("RGB", (256, 256), (40, 30, 25))
        warnings = image_quality_warnings(dark)
        self.assertTrue(any("tối" in warning for warning in warnings))

        sharp = Image.new("RGB", (256, 256), "white")
        draw = ImageDraw.Draw(sharp)
        for y in range(0, 256, 8):
            draw.line((0, y, 255, y), fill="black", width=4)
        blurred = sharp.filter(ImageFilter.GaussianBlur(radius=8))
        warnings = image_quality_warnings(blurred)
        self.assertTrue(any("mờ" in warning for warning in warnings))

    def test_high_risk_recall_is_reported(self):
        # akiec/bcc/mel are high risk; a prediction among those classes counts as caught.
        classes = ["akiec", "bcc", "bkl", "df", "mel", "nv", "vasc"]
        recall = high_risk_recall([0, 1, 4, 5], [0, 5, 4, 5], classes)
        self.assertAlmostEqual(recall, 2 / 3)

    def test_api_rejects_non_skin_before_prediction(self):
        client = flask_app.test_client()
        image = BytesIO()
        Image.new("RGB", (256, 256), (30, 100, 210)).save(image, format="PNG")
        image.seek(0)
        response = client.post(
            "/api/predict",
            data={"image": (image, "blue.png")},
            content_type="multipart/form-data",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("vùng da", response.get_json()["error"])


if __name__ == "__main__":
    unittest.main()
