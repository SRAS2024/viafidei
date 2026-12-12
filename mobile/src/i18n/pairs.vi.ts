/**
 * Vietnamese words of two syllables that a line must not part (src/components/holds.ts):
 * Vietnamese writes a space between the syllables of one word, so a line ended inside
 * "Thứ / Sáu" (Friday) and "cầu / nguyện" (to pray). These are the two-syllable words of the
 * app's own Vietnamese and of the Church's everyday ones; a longer name is its pairs in a
 * chain ("tuần cửu nhật"). Lower case, each written as the dictionaries write it.
 */
const PAIRS = `
thứ hai, thứ ba, thứ tư, thứ năm, thứ sáu, thứ bảy, chủ nhật, chúa nhật,

giáo xứ, giáo hội, giáo phận, giáo hoàng, giáo lý, giáo phụ, giáo dân, giáo triều, hội thánh,
công giáo, kitô giáo, kitô hữu, tín hữu, công đồng, tông đồ, tông huấn, tông thư, thông điệp,
huấn quyền, văn kiện, phụng vụ, thánh lễ, thánh thể, thánh giá, thánh vịnh, thánh thần,
thánh tâm, thánh ca, thánh thiện, thánh địa, kinh thánh, cựu ước, tân ước, lễ vọng, lễ trọng,
lễ kính, lễ nhớ, lễ nghi, nghi lễ, nghi thức, bí tích, cầu nguyện, kinh nguyện, lời nguyện,
lời kinh, kinh cầu, tin kính, kính mừng, lạy cha, sáng danh, nhật tụng, mân côi, chuỗi hạt, tràng hạt, lần hạt,
mầu nhiệm, thương xót, sùng kính, cửu nhật, tuần cửu, tam nhật, tin mừng, phúc âm, bài đọc,
đáp ca, đức mẹ, đức maria, đức tin, đức giáo, thiên chúa, chúa giêsu, chúa kitô, mùa chay,
mùa vọng, thường niên, phục sinh, giáng sinh, thăng thiên, hiển linh, hiện xuống, truyền tin,
lễ lá, lễ tro, xưng tội, xét mình, sám hối, ăn năn, ân sủng, ơn gọi, sứ mạng, bổn mạng,
quan thầy, tước hiệu, tiến sĩ, tử đạo, thiêng liêng, hành hương, linh mục, giám mục, phó tế,
tu sĩ, ngôn sứ, dự tòng, nhà thờ, hiện ra, hiệp thông, truyền thống, linh hồn, thiên thần,
thiên đàng, suy niệm, suy ngẫm, ca ngợi, tạ ơn, gioan tẩy,

tài khoản, mật khẩu, đăng nhập, đăng xuất, đăng ký, hồ sơ, nhật ký, lời nhắc, yêu thích,
cài đặt, thông báo, thiết bị, ngôn ngữ, nội dung, tìm kiếm, tìm thấy, chia sẻ, tải xuống,
tải về, tải lại, địa chỉ, địa điểm, vị trí, định vị, bản đồ, liên hệ, liên kết, liên quan,
hỗ trợ, xác minh, xác nhận, khám phá, bản dịch, bản văn, văn bản, bài viết, âm thanh,
giọng đọc, tốc độ, cho phép, thỏa thuận, điều khoản, chính sách, riêng tư, bảo mật, an toàn,
trình duyệt, ứng dụng, dữ liệu, dịch vụ, trang web, trang chủ, danh sách, danh mục, danh bạ,
mục lục, mục tiêu, cột mốc, hướng dẫn, sự kiện, kiểm tra, hiển thị, đánh dấu, tiếp tục,
bắt đầu, kết thúc, tạm dừng, hoàn thành, hoàn tác, cập nhật, kết nối, kết quả, ngoại tuyến,
trực tuyến, chấp nhận, đồng ý, yêu cầu, vui lòng, thông tin, hôm nay, hôm qua, ngày mai,
hằng ngày, ngày thường, thời gian, thời kỳ, lịch sử, đời sống, gia đình, quốc gia, thành phố,
khu vực, bưu chính, cá nhân, thư viện, trích dẫn, giấy phép, bản quyền, tác giả, tất cả,
toàn bộ, đầy đủ, chế độ, giao diện, biểu tượng, hình ảnh, tự động, sử dụng, thay đổi,
chỉnh sửa, bất kỳ, chúng tôi, chuẩn bị, phiên bản, chủ đề, tiêu đề, ghi chú, cảm ơn,
trở lại, quay lại, thử lại, đặt lại, gửi lại, nhập lại, lưu trữ, lưu giữ, lưu ý, cung cấp,
xử lý, trả lời, câu hỏi, bộ lọc, bộ phận, chất lượng, hợp lệ, bắt buộc, người dùng, hết hạn,
trạng thái, tình trạng, hoạt động, thực hành, quyết định, đặc biệt, chính thức, chính xác,
dâng cúng, dâng hiến, dâng tặng, ủng hộ, biên nhận, số tiền, thanh toán, ký tự, chữ số
`;

/** "giáo xứ": the pair in lower case, one space between. */
export const VIETNAMESE_PAIRS: ReadonlySet<string> = new Set(
  PAIRS.split(/[,\n]+/u)
    .map((pair) => pair.trim().normalize("NFC"))
    .filter(Boolean),
);
