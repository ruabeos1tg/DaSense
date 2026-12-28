// Nội dung Cẩm nang da. Thêm bài mới: chép một khối { ... } rồi sửa chữ.
const ARTICLES = [
  {
    id: "tu-kiem-tra-da",
    title: "Tự kiểm tra da toàn thân tại nhà",
    summary: "Một chiếc gương, đủ ánh sáng và vài phút mỗi tháng.",
    sections: [
      ["Chuẩn bị", ["Chọn phòng đủ sáng, có gương lớn và một gương cầm tay. Sau khi tắm là lúc thuận tiện vì da sạch và dễ quan sát."]],
      ["Thứ tự kiểm tra", ["Nhìn mặt trước và mặt sau cơ thể trong gương, rồi giơ tay lên xem hai bên sườn.", "Xem cẳng tay, nách, lòng bàn tay, móng tay. Tiếp theo là chân, kẽ ngón và lòng bàn chân.", "Dùng gương cầm tay xem gáy, lưng và mông. Rẽ tóc để xem da đầu, hoặc nhờ người thân xem giúp."]],
      ["Ghi lại để so sánh", ["Chụp ảnh nốt cần theo dõi ở cùng khoảng cách và cùng ánh sáng mỗi lần. Thay đổi theo thời gian là dấu hiệu quan trọng, khó nhận ra nếu chỉ dựa vào trí nhớ."]],
    ],
    sources: [
      ["Viện Da liễu Hoa Kỳ (AAD): Melanoma survivors, check your skin", "https://www.aad.org/public/diseases/skin-cancer/types/common/melanoma/survivor-check"],
      ["UCLA Health: How to check for skin cancer", "https://www.uclahealth.org/news/article/mind-your-moles-how-check-skin-cancer"],
    ],
  },
  {
    id: "dau-hieu-nguy-hiem",
    title: "Nốt ruồi nào cần đi khám?",
    summary: "Quy tắc ABCDE và dấu hiệu “nốt khác biệt”.",
    sections: [
      ["Năm dấu hiệu", ["A là bất đối xứng, B là bờ viền không đều, C là nhiều màu, D là đường kính lớn, thường lấy mốc 6 mm, E là thay đổi theo thời gian.", "Ung thư hắc tố vẫn có thể nhỏ hơn 6 mm, nên đừng bỏ qua một nốt nhỏ đang thay đổi."]],
      ["Nốt trông khác hẳn", ["Các nốt ruồi trên cùng một người thường khá giống nhau. Một nốt lạc loài so với phần còn lại đáng được bác sĩ xem."]],
      ["Đi khám khi nào", ["Hãy đặt lịch khi có nốt mới, nốt khác các nốt còn lại, hoặc nốt đang thay đổi, ngứa hay chảy máu."]],
    ],
    sources: [["Viện Da liễu Hoa Kỳ (AAD): ABCDEs of melanoma", "https://www.aad.org/public/diseases/skin-cancer/abcdes-melanoma"]],
  },
  {
    id: "chong-nang",
    title: "Dùng kem chống nắng cho đúng",
    summary: "Chọn loại nào, bôi khi nào và khi nào cần bôi lại.",
    sections: [
      ["Chọn loại nào", ["Tìm ba thông tin trên nhãn: phổ rộng (chống cả UVA và UVB), SPF từ 30 trở lên và có khả năng chịu nước.", "SPF 30 lọc khoảng 97% tia UVB. SPF cao hơn chỉ tăng thêm một chút, và không loại nào lọc được toàn bộ."]],
      ["Bôi thế nào", ["Bôi lên da khô khoảng 15 phút trước khi ra ngoài. Đừng quên tai, gáy, mu bàn chân và môi.", "Khi ở ngoài trời, bôi lại sau mỗi 2 giờ, và ngay sau khi bơi hoặc ra nhiều mồ hôi."]],
      ["Kem thôi chưa đủ", ["Kết hợp đứng trong bóng râm, mặc áo dài tay, đội mũ rộng vành và đeo kính râm."]],
    ],
    sources: [
      ["Viện Da liễu Hoa Kỳ (AAD): How to apply sunscreen", "https://www.aad.org/public/diseases/skin-cancer/prevent/sunscreen-apply"],
      ["Hội Ung thư Hoa Kỳ: How to use sunscreen", "https://www.cancer.org/cancer/risk-prevention/sun-and-uv/how-to-use-sunscreen"],
    ],
  },
  {
    id: "xet-nghiem-ap-da",
    title: "Xét nghiệm áp da tìm nguyên nhân dị ứng",
    summary: "Miếng dán giữ 48 giờ để tìm chất gây viêm da tiếp xúc.",
    sections: [
      ["Dùng để làm gì", ["Xét nghiệm giúp tìm chất gây viêm da tiếp xúc dị ứng, ví dụ niken trong trang sức hoặc hóa chất trong thuốc nhuộm tóc. Nó khác xét nghiệm lẩy da, vốn tìm phản ứng xảy ra ngay."]],
      ["Diễn ra thế nào", ["Nhân viên y tế dán các miếng nhỏ chứa chất thử, thường ở lưng, và giữ trong 48 giờ. Sau khi gỡ, da được đọc kết quả, thường đọc thêm một lần nữa sau đó vì phản ứng có thể đến muộn.", "Trong thời gian này nên giữ miếng dán khô và tránh gãi. Nếu đau rát dữ dội, hãy liên hệ nơi đã làm xét nghiệm."]],
      ["Website này có nhận ra dị ứng không", ["Không. Viêm da dị ứng nằm ngoài 7 nhóm của mô hình, bạn cần khám trực tiếp."]],
    ],
    sources: [
      ["Viện Da liễu Hoa Kỳ (AAD): Patch testing", "https://aad.org/public/diseases/eczema/types/contact-dermatitis/patch-testing-rash"],
      ["DermNet: Patch tests", "https://dermnetnz.org/topics/patch-tests"],
    ],
  },
];

// Bệnh da thường gặp mà mô hình KHÔNG nhận diện. Dùng cho trang bệnh và ô tìm kiếm.
// words: những cách gọi khác để tìm ra bệnh này
const COMMON = [
  {
    id: "me-day", name: "Mề đay", en: "Hives / Urticaria",
    words: "nổi mẩn đỏ phát ban dị ứng ngứa mày đay sưng phù",
    signs: "Các mảng sẩn phù nổi gồ lên, ngứa, to nhỏ khác nhau, có thể lan rộng rồi lặn. Thường đỡ trong vài phút đến vài ngày.",
    care: "Đi khám nếu không đỡ sau 2 ngày, ban lan rộng, hay tái phát hoặc kèm sốt.",
    urgent: "Gọi 115 ngay nếu sưng môi, lưỡi, họng, khó thở, khò khè hoặc choáng váng.",
    source: ["NHS (Anh): Hives", "https://www.nhs.uk/conditions/hives/"],
  },
  {
    id: "cham", name: "Chàm (viêm da cơ địa)", en: "Atopic eczema",
    words: "eczema tổ đỉa ngứa khô da nứt nẻ bong tróc trẻ em",
    signs: "Da khô, ngứa, nứt nẻ hoặc đóng vảy, hay gặp ở khuỷu tay, sau gối và bàn tay. Bệnh có lúc đỡ, lúc bùng lên.",
    care: "Đi khám để được chẩn đoán và hướng dẫn dưỡng ẩm. Khám sớm nếu da rỉ dịch, đóng vảy vàng, sưng đau hoặc kèm sốt, vì có thể đã nhiễm trùng.",
    source: ["NHS (Anh): Atopic eczema", "https://www.nhs.uk/conditions/atopic-eczema/"],
  },
  {
    id: "viem-da-tiep-xuc", name: "Viêm da tiếp xúc", en: "Contact dermatitis",
    words: "dị ứng mỹ phẩm niken trang sức thuốc nhuộm tóc hóa chất xà phòng ngứa đỏ rát",
    signs: "Da đỏ, ngứa hoặc rát ở đúng vùng chạm vào chất gây kích ứng hay dị ứng, có thể xuất hiện sau vài giờ đến vài ngày.",
    care: "Ngừng tiếp xúc với chất nghi ngờ. Nếu tái phát mà không rõ nguyên nhân, bác sĩ có thể chỉ định xét nghiệm áp da.",
    source: ["DermNet: Patch tests", "https://dermnetnz.org/topics/patch-tests"],
  },
  {
    id: "mun", name: "Mụn trứng cá", en: "Acne",
    words: "mụn bọc mụn đầu đen mụn ẩn mụn mủ da dầu nhờn",
    signs: "Da dầu, nổi mụn ở mặt, ngực hoặc lưng, từ vài nốt nhẹ đến cục sâu và đau dưới da.",
    care: "Rửa mặt dịu nhẹ, không nặn hay chà mạnh vì dễ để lại sẹo. Đi khám nếu mụn nặng, đau, để lại sẹo hoặc làm bạn buồn phiền.",
    source: ["NHS (Anh): Acne", "https://www.nhs.uk/conditions/acne-old/"],
  },
  {
    id: "nam-da", name: "Nấm da (hắc lào)", en: "Ringworm",
    words: "lác đồng tiền nấm da đầu nấm kẽ chân ngứa vòng tròn lây",
    signs: "Ban hình vòng, có vảy, ngứa, lan dần ra ngoài. Lây qua người, vật nuôi hoặc đồ dùng chung.",
    care: "Hỏi dược sĩ về thuốc chống nấm và dùng đủ thời gian được dặn. Đi khám nếu không đỡ hoặc nấm ở da đầu. Không dùng chung khăn, lược.",
    source: ["NHS (Anh): Ringworm", "https://www.nhs.uk/conditions/ringworm/"],
  },
  {
    id: "vay-nen", name: "Vảy nến", en: "Psoriasis",
    words: "vẩy nến bong vảy trắng bạc mảng đỏ khuỷu tay đầu gối da đầu",
    signs: "Mảng da dày, khô, phủ vảy, hay gặp ở khuỷu tay, đầu gối, da đầu và lưng dưới. Bệnh không lây.",
    care: "Đi khám để được chẩn đoán và điều trị. Khám sớm nếu có nốt mủ, sốt hoặc đau khớp.",
    source: ["NHS (Anh): Psoriasis", "https://www.nhs.uk/conditions/psoriasis/"],
  },
  {
    id: "zona", name: "Zona (giời leo)", en: "Shingles",
    words: "zona thần kinh dời leo mụn nước đau rát một bên thủy đậu herpes",
    signs: "Đau hoặc châm chích ở một vùng da, vài ngày sau nổi ban và mụn nước, thường chỉ ở một bên cơ thể.",
    care: "Đi khám trong vòng 3 ngày từ khi nổi ban, vì thuốc kháng virus có tác dụng tốt nhất trong thời gian này.",
    urgent: "Đi khám ngay nếu ban ở gần mắt hoặc mũi, nhìn mờ, đang mang thai hoặc có hệ miễn dịch yếu.",
    source: ["NHS (Anh): Shingles", "https://www.nhs.uk/conditions/shingles/"],
  },
];

// Hướng điều trị tham khảo cho 7 nhóm mô hình nhận diện. Không ghi liều dùng.
const TREATMENT = {
  akiec: {
    goal: "Loại bỏ vùng da tổn thương do nắng và ngăn tiến triển thành ung thư. Vài đốm nhẹ có khi chỉ cần chống nắng, dưỡng ẩm và theo dõi.",
    options: [
      "Áp lạnh bằng nitơ lỏng cho từng đốm.",
      "Thuốc bôi kê đơn như fluorouracil hoặc imiquimod khi có nhiều đốm.",
      "Quang động học: bôi chất nhạy sáng rồi chiếu đèn.",
      "Nạo hoặc cắt bỏ và xét nghiệm nếu nốt dày, đau, loét hoặc to nhanh.",
    ],
    source: ["Bác sĩ Gia đình Hoa Kỳ (AAFP): Treatment options for actinic keratoses", "https://www.aafp.org/pubs/afp/issues/2007/0901/p667.html"],
  },
  bcc: {
    goal: "Lấy hết khối u. Bác sĩ thường sinh thiết để biết loại u trước khi chọn cách điều trị.",
    options: [
      "Phẫu thuật cắt bỏ là cách phổ biến nhất, thường chỉ cần gây tê tại chỗ.",
      "Phẫu thuật Mohs: lấy từng lớp mỏng và soi ngay, hay dùng ở mặt hoặc u nguy cơ cao.",
      "Nạo và đốt điện, thuốc bôi hoặc quang động học cho một số u nông, nguy cơ thấp.",
      "Xạ trị khi không phẫu thuật được.",
    ],
    source: ["Hội Ung thư Hoa Kỳ: Treating basal cell carcinoma", "https://www.cancer.org/cancer/types/basal-cell-carcinoma/treating.html"],
  },
  mel: {
    goal: "Cắt bỏ càng sớm càng tốt. Hướng điều trị tùy độ dày của u và việc đã lan hay chưa.",
    options: [
      "Cắt trọn nốt nghi ngờ để xét nghiệm, đây là bước xác định bệnh.",
      "Cắt rộng thêm vùng da lành xung quanh sau khi có kết quả.",
      "Kiểm tra hạch gần nhất ở một số giai đoạn.",
      "Miễn dịch hoặc thuốc nhắm trúng đích khi bệnh đã lan hoặc có nguy cơ tái phát cao.",
    ],
    urgent: "Không chờ theo dõi thêm tại nhà. Hãy đặt lịch khám da liễu hoặc ung bướu sớm nhất có thể.",
    source: ["NHS (Anh): Treatment for melanoma", "https://www.nhs.uk/conditions/melanoma-skin-cancer/treatment/"],
  },
  bkl: {
    goal: "Thường không cần điều trị. Có thể lấy đi khi nốt vướng, ngứa, mất thẩm mỹ hoặc trông giống ung thư.",
    options: [
      "Áp lạnh bằng nitơ lỏng.",
      "Nạo hoặc cắt gọt bề mặt sau khi gây tê.",
      "Đốt điện.",
      "Gửi mẫu xét nghiệm nếu bác sĩ còn nghi ngờ.",
    ],
    source: ["Viện Da liễu Hoa Kỳ (AAD): Seborrheic keratoses", "https://www.aad.org/public/diseases/bumps-and-growths/seborrheic-keratoses"],
  },
  df: {
    goal: "Thường không cần điều trị, trừ khi nốt gây đau, ngứa hoặc ảnh hưởng thẩm mỹ.",
    options: [
      "Theo dõi định kỳ, đi khám nếu nốt to lên hoặc thay đổi.",
      "Phẫu thuật cắt bỏ, có thể để lại sẹo.",
      "Áp lạnh để làm nốt phẳng bớt.",
    ],
    source: ["Bác sĩ Gia đình Hoa Kỳ (AAFP): Diagnosing common benign skin tumors", "https://www.aafp.org/afp/2024/1000/diagnosing-benign-skin-tumors"],
  },
  nv: {
    goal: "Nốt ruồi lành tính không cần điều trị, chỉ cần theo dõi thay đổi.",
    options: [
      "Chụp ảnh định kỳ và so sánh theo quy tắc ABCDE.",
      "Bác sĩ cắt bỏ và gửi xét nghiệm nếu nốt có dấu hiệu nghi ngờ.",
      "Muốn tẩy vì thẩm mỹ thì cần bác sĩ da liễu kiểm tra trước, để không bỏ sót ung thư.",
    ],
    source: ["Viện Da liễu Hoa Kỳ (AAD): ABCDEs of melanoma", "https://www.aad.org/public/diseases/skin-cancer/abcdes-melanoma"],
  },
  vasc: {
    goal: "Tùy loại. U mạch anh đào thường không cần điều trị, còn u hạt sinh mủ hay chảy máu nên thường cần lấy đi.",
    options: [
      "Laser hoặc đốt điện cho u mạch nhỏ.",
      "Nạo và đốt điện cầm máu, hoặc cắt bỏ, với u hạt sinh mủ.",
      "Gửi mẫu xét nghiệm khi chưa rõ chẩn đoán.",
    ],
    urgent: "Nếu nốt đang chảy máu, ấn chặt bằng gạc sạch liên tục 10 phút. Đi cấp cứu nếu máu không cầm.",
    source: ["Bác sĩ Gia đình Hoa Kỳ (AAFP): Diagnosing common benign skin tumors", "https://www.aafp.org/afp/2024/1000/diagnosing-benign-skin-tumors"],
  },
};

const PAGES = [
  ["Chụp ảnh soi da", "soi-da.html?chup=1", "camera phân tích tải ảnh nhận diện"],
  ["Lịch sử phân tích", "lich-su.html", "đã lưu kết quả cũ"],
  ["Quy tắc ABCDE", "soi-da.html#abcde", "nốt ruồi tự kiểm tra"],
];
