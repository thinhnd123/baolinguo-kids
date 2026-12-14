import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ScanSearch,
  Volume2,
  Eye,
  EyeOff,
  RotateCcw,
  Sparkles,
  Trophy,
  Play,
  SkipForward,
  Clock,
  CheckCircle2,
  XCircle,
  Radar,
} from 'lucide-react';
import { DEFAULT_GAME_CONFIG } from '../config/gameConfig';
import { INITIAL_VOCAB } from '../data/vocabData';
import { fireCelebration, shuffleArray } from '../utils/gameHelpers';
import { playSfx, speakChinese } from '../utils/soundEffects';

const ROUND_SECONDS = 20;
const OPTION_LABELS = ['A', 'B', 'C', 'D'];

const RADICAL_CATALOG = [
  // 1 nét (6 bộ)
  { char: '一', name: 'Nhất (1 nét)', hint: 'Một, số một, thống nhất' },
  { char: '丨', name: 'Cổn (nét sổ)', hint: 'Nét sổ thẳng, thông suốt' },
  { char: '丶', name: 'Chủ (chấm)', hint: 'Dấu chấm, điểm nhấn' },
  { char: '丿', name: 'Phiệt (nét xiên trái)', hint: 'Nét xiên sang trái' },
  { char: '乙', name: 'Ất', hint: 'Can Ất, uốn cong' },
  { char: '亅', name: 'Quyết (nét móc)', hint: 'Nét sổ có móc' },

  // 2 nét (23 bộ)
  { char: '二', name: 'Nhị (số hai)', hint: 'Hai, số hai, đôi' },
  { char: '亠', name: 'Đầu', hint: 'Phần đầu, đỉnh trên' },
  { char: '人', name: 'Nhân (người)', hint: 'Con người, nhân loại' },
  { char: '儿', name: 'Nhi (chân người)', hint: 'Biến thể chân người, trẻ nhỏ' },
  { char: '入', name: 'Nhập (vào)', hint: 'Đi vào, tiếp nhận' },
  { char: '八', name: 'Bát (tám / chia tách)', hint: 'Số tám, phân chia, tách ra' },
  { char: '冂', name: 'Quynh (vùng biên)', hint: 'Vành ngoài, khu vực, biên giới' },
  { char: '冖', name: 'Mịch (trùm lên)', hint: 'Che phủ, trùm lên trên' },
  { char: '冫', name: 'Băng (nước đá)', hint: 'Liên quan băng giá, lạnh' },
  { char: '几', name: 'Kỷ (ghế đẩu)', hint: 'Chiếc ghế nhỏ, gần' },
  { char: '凵', name: 'Khảm (há miệng / hố)', hint: 'Miệng mở, hố trũng' },
  { char: '刀', name: 'Đao (con dao)', hint: 'Dao, kiếm, cắt gọt' },
  { char: '力', name: 'Lực (sức mạnh)', hint: 'Sức lực, năng lượng, cố gắng' },
  { char: '勹', name: 'Bao (bao bọc)', hint: 'Ôm gọn, bao bọc' },
  { char: '匕', name: 'Chủy (thìa / dao găm)', hint: 'Cái thìa, mũi nhọn' },
  { char: '匚', name: 'Phương (hòm đựng)', hint: 'Cái hộp, khung chứa' },
  { char: '匸', name: 'Hệ (che giấu)', hint: 'Che giấu, ẩn khuất' },
  { char: '十', name: 'Thập (số mười)', hint: 'Số mười, đầy đủ, giao nhau' },
  { char: '卜', name: 'Bốc (xem bói)', hint: 'Chiêm bốc, dự đoán' },
  { char: '卩', name: 'Tiết (đốt tre / ấn tín)', hint: 'Khớp nối, đốt tre, phù hiệu' },
  { char: '厂', name: 'Hán (sườn núi / vách đá)', hint: 'Mái hiên, vách đá, nhà xưởng' },
  { char: '厶', name: 'Tư (riêng tư)', hint: 'Riêng tư, tự mình' },
  { char: '又', name: 'Hựu (lại nữa / tay phải)', hint: 'Lặp lại, bàn tay phải' },

  // 3 nét (31 bộ)
  { char: '口', name: 'Khẩu (miệng)', hint: 'Miệng, lời nói, ăn uống' },
  { char: '囗', name: 'Vi (vây quanh)', hint: 'Bao quanh, ranh giới, quốc gia' },
  { char: '土', name: 'Thổ (đất)', hint: 'Đất đai, thổ nhưỡng, nền tảng' },
  { char: '士', name: 'Sĩ (kẻ sĩ)', hint: 'Học giả, người có học, chức vụ' },
  { char: '夂', name: 'Truy (đi chậm)', hint: 'Bước chân đi tới' },
  { char: '夊', name: 'Tuy (đi chậm chạp)', hint: 'Bước đi chậm rãi' },
  { char: '夕', name: 'Tịch (chiều tối)', hint: 'Buổi chiều, hoàng hôn, đêm' },
  { char: '大', name: 'Đại (to lớn)', hint: 'To lớn, vĩ đại, trưởng thành' },
  { char: '女', name: 'Nữ (phụ nữ)', hint: 'Nữ giới, phái nữ, tính chất' },
  { char: '子', name: 'Tử (con)', hint: 'Con cái, hạt giống, mầm non' },
  { char: '宀', name: 'Miên (mái nhà)', hint: 'Nhà cửa, không gian trong nhà' },
  { char: '寸', name: 'Thốn (đơn vị đo)', hint: 'Đơn vị đo, bàn tay, chừng mực' },
  { char: '小', name: 'Tiểu (nhỏ bé)', hint: 'Nhỏ, bé, ít' },
  { char: '尢', name: 'Uông (yếu ớt / khập khiễng)', hint: 'Khập khiễng, yếu đuối' },
  { char: '尸', name: 'Thi (tư thế nằm / thân thể)', hint: 'Tư thế cơ thể, nơi trú ngụ' },
  { char: '屮', name: 'Triệt (mầm cây)', hint: 'Cây non mới nhú' },
  { char: '山', name: 'Sơn (núi)', hint: 'Núi non, đồi núi' },
  { char: '巛', name: 'Xuyên (sông ngòi)', hint: 'Dòng sông, dòng chảy' },
  { char: '工', name: 'Công (thợ / công việc)', hint: 'Công việc, chế tác, kỹ thuật' },
  { char: '己', name: 'Kỷ (bản thân)', hint: 'Chính mình, bản thân' },
  { char: '巾', name: 'Cân (khăn)', hint: 'Khăn, vải vóc' },
  { char: '干', name: 'Can (can thiệp / khô ráo)', hint: 'Can thiệp, thân cây, khô' },
  { char: '幺', name: 'Yêu (nhỏ nhắn / tơ nhỏ)', hint: 'Nhỏ bé, mảnh mai' },
  { char: '广', name: 'Nghiễm (mái nhà rộng)', hint: 'Mái hiên rộng, nơi chốn' },
  { char: '廴', name: 'Dẫn (bước dài)', hint: 'Bước đi dài, kéo dài' },
  { char: '廾', name: 'Củng (chắp hai tay)', hint: 'Hai tay nâng lên, chắp tay' },
  { char: '弋', name: 'Dặc (cọc / bắn tên)', hint: 'Cọc gỗ, mũi tên' },
  { char: '弓', name: 'Cung (cây cung)', hint: 'Cung tên, cong như cánh cung' },
  { char: '彐', name: 'Ký (đầu nhím)', hint: 'Mõm thú, đầu nhím' },
  { char: '彡', name: 'Sam (lông / râu / nét phẩy)', hint: 'Lông, tia sáng, hoa văn' },
  { char: '彳', name: 'Xích (bước chân nhỏ)', hint: 'Bước đi, đường sá, hành động' },

  // 4 nét (34 bộ)
  { char: '心', name: 'Tâm (tim / lòng)', hint: 'Trái tim, tâm trí, cảm xúc' },
  { char: '戈', name: 'Qua (cây kích)', hint: 'Vũ khí cổ, chiến đấu' },
  { char: '戶', name: 'Hộ (cửa một cánh)', hint: 'Cửa nhà, hộ gia đình' },
  { char: '手', name: 'Thủ (tay)', hint: 'Bàn tay, thao tác, cầm nắm' },
  { char: '支', name: 'Chi (cành nhánh)', hint: 'Cành cây, chi nhánh, nâng đỡ' },
  { char: '攴', name: 'Phộc (gõ nhẹ)', hint: 'Gõ, đánh nhẹ, tác động' },
  { char: '文', name: 'Văn (chữ viết / văn hóa)', hint: 'Văn tự, văn hóa, hoa văn' },
  { char: '斗', name: 'Đẩu (cái đấu đong)', hint: 'Cái đấu, chòm sao Bắc Đẩu' },
  { char: '斤', name: 'Cân (cái rìu / cân)', hint: 'Cái rìu, đơn vị cân nặng' },
  { char: '方', name: 'Phương (vuông / phương hướng)', hint: 'Phương hướng, cách thức, vuông vức' },
  { char: '无', name: 'Vô (không có)', hint: 'Không, trống rỗng' },
  { char: '日', name: 'Nhật (mặt trời / ngày)', hint: 'Mặt trời, ngày, thời gian' },
  { char: '曰', name: 'Viết (nói rằng)', hint: 'Nói, bàn luận' },
  { char: '月', name: 'Nguyệt (mặt trăng / tháng)', hint: 'Mặt trăng, tháng, cơ thể' },
  { char: '木', name: 'Mộc (cây gỗ)', hint: 'Cây cối, gỗ, thực vật' },
  { char: '欠', name: 'Khiếm (thiếu hụt / ngáp)', hint: 'Thiếu, nợ, thở ra/ngáp' },
  { char: '止', name: 'Chỉ (dừng lại)', hint: 'Dừng lại, bàn chân, ngăn chặn' },
  { char: '歹', name: 'Đãi (xấu xa / xương tàn)', hint: 'Điều ác, tàn hại, xương cốt' },
  { char: '殳', name: 'Thù (binh khí dài)', hint: 'Cây gậy, binh khí' },
  { char: '毋', name: 'Vô (chớ / không)', hint: 'Không, chớ, cấm đoán' },
  { char: '比', name: 'Tỷ (so sánh)', hint: 'So sánh, sánh đôi' },
  { char: '毛', name: 'Mao (lông)', hint: 'Lông thú, lông vũ, tơ mảnh' },
  { char: '氏', name: 'Thị (họ / dòng dõi)', hint: 'Họ tộc, danh xưng' },
  { char: '气', name: 'Khí (hơi khí)', hint: 'Không khí, khí lực, hơi thở' },
  { char: '水', name: 'Thủy (nước)', hint: 'Nước, chất lỏng, sông biển' },
  { char: '火', name: 'Hỏa (lửa)', hint: 'Lửa, nhiệt độ, ánh sáng' },
  { char: '爪', name: 'Trảo (móng vuốt)', hint: 'Móng vuốt, bàn tay vươn xuống' },
  { char: '父', name: 'Phụ (cha)', hint: 'Người cha, bậc tiền bối' },
  { char: '爻', name: 'Hào (quẻ dịch)', hint: 'Nét hào trong kinh Dịch' },
  { char: '爿', name: 'Tường (mảnh gỗ / nửa mảnh)', hint: 'Mảnh gỗ chẻ dọc' },
  { char: '片', name: 'Phiến (mảnh / tấm)', hint: 'Miếng, tấm, mảnh mỏng' },
  { char: '牙', name: 'Nha (răng)', hint: 'Răng, răng nanh' },
  { char: '牛', name: 'Ngưu (trâu / bò)', hint: 'Trâu bò, gia súc' },
  { char: '犬', name: 'Khuyển (chó)', hint: 'Loài chó, động vật' },

  // 5 nét (23 bộ)
  { char: '玄', name: 'Huyền (màu đen huyền bí)', hint: 'Sâu thẳm, huyền bí, màu sẫm' },
  { char: '玉', name: 'Ngọc (viên ngọc)', hint: 'Ngọc quý, đá quý' },
  { char: '瓜', name: 'Qua (dưa)', hint: 'Các loại dưa, quả dây leo' },
  { char: '瓦', name: 'Ngõa (ngói)', hint: 'Ngói lợp, gốm ngói' },
  { char: '甘', name: 'Cam (ngọt)', hint: 'Vị ngọt, cam tâm' },
  { char: '生', name: 'Sinh (sinh ra / sống)', hint: 'Sinh sôi, sự sống, tươi mới' },
  { char: '用', name: 'Dụng (sử dụng)', hint: 'Dùng, sử dụng, công dụng' },
  { char: '田', name: 'Điền (ruộng)', hint: 'Ruộng đất, đồng ruộng, ô vuông' },
  { char: '疋', name: 'Thất (cuộn vải / chân)', hint: 'Đơn vị vải, bước chân' },
  { char: '疒', name: 'Nạch (bệnh tật)', hint: 'Liên quan bệnh tật, thân thể đau yếu' },
  { char: '癶', name: 'Bát (đạp chân / tách ra)', hint: 'Hai chân bước đi, tách rời' },
  { char: '白', name: 'Bạch (màu trắng)', hint: 'Màu trắng, rõ ràng, sáng tỏ' },
  { char: '皮', name: 'Bì (da)', hint: 'Làn da, vỏ ngoài' },
  { char: '皿', name: 'Mãnh (bát đĩa / đồ đựng)', hint: 'Chén bát, đồ đựng thức ăn' },
  { char: '目', name: 'Mục (mắt)', hint: 'Con mắt, nhìn ngắm, hạng mục' },
  { char: '矛', name: 'Mâu (cây giáo)', hint: 'Ngọn giáo, mâu thuẫn' },
  { char: '矢', name: 'Thỉ (mũi tên)', hint: 'Mũi tên, thẳng tắp' },
  { char: '石', name: 'Thạch (đá)', hint: 'Hòn đá, khoáng vật, cứng rắn' },
  { char: '示', name: 'Thị (chỉ thị / thần linh)', hint: 'Biểu thị, tế lễ, tín ngưỡng' },
  { char: '禸', name: 'Nhựu (dấu chân thú)', hint: 'Dấu chân dã thú' },
  { char: '禾', name: 'Hòa (cây lúa)', hint: 'Lúa mạch, ngũ cốc, nông nghiệp' },
  { char: '穴', name: 'Huyệt (hang động)', hint: 'Hang, hốc, lỗ trống' },
  { char: '立', name: 'Lập (đứng)', hint: 'Đứng thẳng, thành lập' },

  // 6 nét (29 bộ)
  { char: '竹', name: 'Trúc (cây tre)', hint: 'Tre trúc, vật làm từ tre' },
  { char: '米', name: 'Mễ (hạt gạo)', hint: 'Gạo, lương thực, hạt nhỏ' },
  { char: '糸', name: 'Mịch (tơ sợi)', hint: 'Sợi tơ, dây chỉ, sự kết nối' },
  { char: '缶', name: 'Phẫu (đồ sành)', hint: 'Bình sành, chum vại' },
  { char: '网', name: 'Võng (cái lưới)', hint: 'Lưới, mạng lưới' },
  { char: '羊', name: 'Dương (con dê)', hint: 'Dê, cừu, điều tốt lành' },
  { char: '羽', name: 'Vũ (lông vũ / cánh)', hint: 'Lông chim, cánh, bay lượn' },
  { char: '老', name: 'Lão (già)', hint: 'Người lớn tuổi, lâu năm, kinh nghiệm' },
  { char: '而', name: 'Nhi (mà / râu)', hint: 'Từ nối, râu quai nón' },
  { char: '耒', name: 'Lỗi (cái cày)', hint: 'Nông cụ cày đất' },
  { char: '耳', name: 'Nhĩ (tai)', hint: 'Đôi tai, lắng nghe' },
  { char: '聿', name: 'Duật (cây bút)', hint: 'Bút viết, ghi chép' },
  { char: '肉', name: 'Nhục (thịt)', hint: 'Thịt, cơ bắp, phần cơ thể' },
  { char: '臣', name: 'Thần (bề tôi)', hint: 'Quan lại, bề tôi' },
  { char: '自', name: 'Tự (tự mình)', hint: 'Tự thân, bắt nguồn từ' },
  { char: '至', name: 'Chí (đến)', hint: 'Đi tới, đạt đến, tột cùng' },
  { char: '臼', name: 'Cữu (cái cối)', hint: 'Cối giã gạo' },
  { char: '舌', name: 'Thiệt (cái lưỡi)', hint: 'Lưỡi, lời nói, nếm vị' },
  { char: '舛', name: 'Suyển (sai lệch / trái ngược)', hint: 'Trái ngược, sai lầm' },
  { char: '舟', name: 'Chu (cái thuyền)', hint: 'Thuyền bè, đi lại trên nước' },
  { char: '艮', name: 'Cấn (dừng lại / quẻ Cấn)', hint: 'Cứng rắn, dừng lại, quẻ Cấn' },
  { char: '色', name: 'Sắc (màu sắc)', hint: 'Màu sắc, vẻ mặt, sắc thái' },
  { char: '艸', name: 'Thảo (cỏ)', hint: 'Cỏ cây, hoa lá, thực vật' },
  { char: '虍', name: 'Hổ (vằn vện / con hổ)', hint: 'Liên quan loài hổ, oai phong' },
  { char: '虫', name: 'Trùng (sâu bọ / côn trùng)', hint: 'Côn trùng, sinh vật nhỏ' },
  { char: '血', name: 'Huyết (máu)', hint: 'Máu huyết, huyết mạch' },
  { char: '行', name: 'Hành (đi / hàng lối)', hint: 'Đi lại, hành động, hàng lối' },
  { char: '衣', name: 'Y (áo / quần áo)', hint: 'Y phục, quần áo, che chở' },
  { char: '襾', name: 'Á (che đậy)', hint: 'Che phủ phía trên' },

  // 7 nét (20 bộ)
  { char: '見', name: 'Kiến (nhìn thấy)', hint: 'Nhìn, thấy, gặp gỡ' },
  { char: '角', name: 'Giác (sừng / góc)', hint: 'Sừng thú, góc cạnh' },
  { char: '言', name: 'Ngôn (lời nói)', hint: 'Lời nói, ngôn ngữ, trao đổi' },
  { char: '谷', name: 'Cốc (thung lũng)', hint: 'Khe núi, thung lũng' },
  { char: '豆', name: 'Đậu (hạt đậu)', hint: 'Cây họ đậu, hạt đậu' },
  { char: '豕', name: 'Thỉ (con lợn)', hint: 'Con lợn, gia súc' },
  { char: '豸', name: 'Trãi (thú không chân / loài thú)', hint: 'Động vật có thân dài' },
  { char: '貝', name: 'Bối (vỏ sò / tiền bạc)', hint: 'Vỏ sò, tài sản, tiền tệ' },
  { char: '赤', name: 'Xích (màu đỏ)', hint: 'Màu đỏ, thuần khiết, chân thành' },
  { char: '走', name: 'Tẩu (chạy / đi)', hint: 'Chạy, bước đi nhanh' },
  { char: '足', name: 'Túc (chân / đủ)', hint: 'Bàn chân, đầy đủ' },
  { char: '身', name: 'Thân (thân thể)', hint: 'Cơ thể, bản thân' },
  { char: '車', name: 'Xa (xe cộ)', hint: 'Xe, phương tiện giao thông' },
  { char: '辛', name: 'Tân (cay / vất vả)', hint: 'Vị cay, gian khổ, can Tân' },
  { char: '辰', name: 'Thần (thời điểm / địa chi Thìn)', hint: 'Thời gian, canh giờ, rồng/Thìn' },
  { char: '辵', name: 'Sước (đi lại)', hint: 'Di chuyển, đường đi, bước chân' },
  { char: '邑', name: 'Ấp (vùng đất / thành ấp)', hint: 'Khu dân cư, địa danh' },
  { char: '酉', name: 'Dậu (bình rượu / địa chi Dậu)', hint: 'Rượu, đồ uống lên men' },
  { char: '釆', name: 'Biện (phân biệt)', hint: 'Phân loại, nhận biết' },
  { char: '里', name: 'Lý (dặm / xóm làng)', hint: 'Xóm làng, đơn vị đo quãng đường' },

  // 8 nét (9 bộ)
  { char: '金', name: 'Kim (kim loại / vàng)', hint: 'Kim loại, vàng bạc, tiền' },
  { char: '長', name: 'Trường (dài / lớn lên)', hint: 'Dài, trưởng thành, đứng đầu' },
  { char: '門', name: 'Môn (cánh cửa)', hint: 'Cửa ra vào, cổng, môn học' },
  { char: '阜', name: 'Phụ (gò đất)', hint: 'Gò đồi, địa hình cao' },
  { char: '隶', name: 'Đãi (đuổi kịp / thuộc hạ)', hint: 'Bám theo, phụ thuộc' },
  { char: '隹', name: 'Truy (chim đuôi ngắn)', hint: 'Các loài chim nhỏ' },
  { char: '雨', name: 'Vũ (mưa)', hint: 'Mưa, hiện tượng thời tiết' },
  { char: '青', name: 'Thanh (xanh biếc / non trẻ)', hint: 'Màu xanh cây/trời, tươi trẻ' },
  { char: '非', name: 'Phi (không / sai)', hint: 'Phủ định, không phải' },

  // 9 nét (11 bộ)
  { char: '面', name: 'Diện (mặt / bề mặt)', hint: 'Gương mặt, bề mặt, mì' },
  { char: '革', name: 'Cách (da thuộc / đổi mới)', hint: 'Da thú đã thuộc, cải cách' },
  { char: '韋', name: 'Vi (da mềm / bao quanh)', hint: 'Da thuộc mềm, vây quanh' },
  { char: '韭', name: 'Cửu (rau hẹ)', hint: 'Rau hẹ, thực vật' },
  { char: '音', name: 'Âm (âm thanh)', hint: 'Tiếng động, âm nhạc, phát âm' },
  { char: '頁', name: 'Hiệt (trang giấy / đầu)', hint: 'Trang sách, phần đầu' },
  { char: '風', name: 'Phong (gió)', hint: 'Gió, phong cách, khí hậu' },
  { char: '飛', name: 'Phi (bay)', hint: 'Bay lượn, tốc độ cao' },
  { char: '食', name: 'Thực (ăn / thức ăn)', hint: 'Ăn uống, lương thực, món ăn' },
  { char: '首', name: 'Thủ (đầu / đứng đầu)', hint: 'Cái đầu, đứng đầu, bài/khúc' },
  { char: '香', name: 'Hương (thơm)', hint: 'Hương thơm, mùi hương' },

  // 10 nét (8 bộ)
  { char: '馬', name: 'Mã (con ngựa)', hint: 'Loài ngựa, di chuyển nhanh' },
  { char: '骨', name: 'Cốt (xương)', hint: 'Xương cốt, khung xương' },
  { char: '高', name: 'Cao (cao lớn)', hint: 'Chiều cao, cao cấp' },
  { char: '髟', name: 'Bưu (tóc dài)', hint: 'Tóc, râu tóc' },
  { char: '鬥', name: 'Đấu (đánh nhau / tranh đấu)', hint: 'Thi đấu, tranh đua' },
  { char: '鬯', name: 'Sưởng (rượu thơm tế lễ)', hint: 'Rượu thơm dùng khi tế lễ' },
  { char: '鬲', name: 'Lịch (cái vạc có chân)', hint: 'Nồi đồng ba chân' },
  { char: '鬼', name: 'Quỷ (ma quỷ / linh hồn)', hint: 'Yếu tố siêu nhiên, kỳ bí' },

  // 11 nét (6 bộ)
  { char: '魚', name: 'Ngư (con cá)', hint: 'Cá, sinh vật dưới nước' },
  { char: '鳥', name: 'Điểu (con chim)', hint: 'Chim chóc, gia cầm' },
  { char: '鹵', name: 'Lỗ (đất mặn / muối)', hint: 'Muối, vị mặn, vùng ven biển' },
  { char: '鹿', name: 'Lộc (con hươu)', hint: 'Hươu, nai' },
  { char: '麥', name: 'Mạch (lúa mì)', hint: 'Lúa mì, ngũ cốc' },
  { char: '麻', name: 'Ma (cây gai / tê)', hint: 'Cây gai, vừng/mè, cảm giác tê' },

  // 12 nét (4 bộ)
  { char: '黃', name: 'Hoàng (màu vàng)', hint: 'Màu vàng' },
  { char: '黍', name: 'Thử (cây kê)', hint: 'Ngũ cốc, hạt kê' },
  { char: '黑', name: 'Hắc (màu đen)', hint: 'Màu đen, tối' },
  { char: '黹', name: 'Chỉ (thêu thùa)', hint: 'May vá, thêu thùa' },

  // 13 nét (4 bộ)
  { char: '黽', name: 'Mãnh (con ếch / nhái)', hint: 'Loài ếch nhái, cố gắng' },
  { char: '鼎', name: 'Đỉnh (cái đỉnh)', hint: 'Vạc đồng ba chân, vững chãi' },
  { char: '鼓', name: 'Cổ (cái trống)', hint: 'Trống, nhịp điệu, cổ vũ' },
  { char: '鼠', name: 'Thử (con chuột)', hint: 'Loài chuột' },

  // 14 nét (2 bộ)
  { char: '鼻', name: 'Tị (cái mũi)', hint: 'Mũi, khứu giác' },
  { char: '齊', name: 'Tề (đều nhau / chỉnh tề)', hint: 'Ngay ngắn, đồng đều' },

  // 15 nét (1 bộ)
  { char: '齒', name: 'Xỉ (răng hàm)', hint: 'Răng' },

  // 16 nét (2 bộ)
  { char: '龍', name: 'Long (con rồng)', hint: 'Rồng, biểu tượng cát tường' },
  { char: '龜', name: 'Quy (con rùa)', hint: 'Rùa, trường thọ' },

  // 17 nét (1 bộ)
  { char: '龠', name: 'Dược (ống sáo cổ)', hint: 'Nhạc cụ thổi cổ xưa' },
];

const CHAR_TO_RADICALS = {
  好: ['女', '子'],
  妈: ['女', '马'],
  姐: ['女', '且'],
  妹: ['女', '未'],
  她: ['女', '也'],
  喝: ['口', '日', '人'],
  吃: ['口', '乞'],
  唱: ['口', '日'],
  吗: ['口', '马'],
  呢: ['口', '尼'],
  吧: ['口', '巴'],
  叫: ['口', '丩'],
  听: ['口', '斤'],
  想: ['木', '目', '心'],
  忙: ['忄', '亡'],
  怕: ['忄', '白'],
  快: ['忄', '夬'],
  情: ['忄', '青'],
  懂: ['忄', '董'],
  爱: ['爫', '冖', '友'],
  水: ['水'],
  江: ['氵', '工'],
  河: ['氵', '可'],
  海: ['氵', '每'],
  洗: ['氵', '先'],
  清: ['氵', '青'],
  汗: ['氵', '干'],
  茶: ['艹', '人', '木'],
  花: ['艹', '化'],
  草: ['艹', '早'],
  菜: ['艹', '采'],
  树: ['木', '又', '寸'],
  休: ['亻', '木'],
  你: ['亻', '尔'],
  他: ['亻', '也'],
  们: ['亻', '门'],
  住: ['亻', '主'],
  做: ['亻', '古', '攵'],
  什: ['亻', '十'],
  打: ['扌', '丁'],
  找: ['扌', '戈'],
  拿: ['合', '手'],
  抓: ['扌', '爪'],
  拉: ['扌', '立'],
  推: ['扌', '隹'],
  这: ['辶', '文'],
  那: ['阝', '冉'],
  进: ['辶', '井'],
  还: ['辶', '不'],
  送: ['辶', '关'],
  过: ['辶', '寸'],
  饭: ['饣', '反'],
  饿: ['饣', '我'],
  馆: ['饣', '官'],
  家: ['宀', '豕'],
  学: ['子', '冖'],
  字: ['宀', '子'],
  客: ['宀', '各'],
  室: ['宀', '至'],
  书: ['书'],
  看: ['手', '目'],
  眼: ['目', '艮'],
  睡: ['目', '垂'],
  明: ['日', '月'],
  早: ['日', '十'],
  晚: ['日', '免'],
  时: ['日', '寸'],
  晴: ['日', '青'],
  说: ['讠', '兑'],
  话: ['讠', '舌'],
  请: ['讠', '青'],
  谢: ['讠', '身', '寸'],
  谁: ['讠', '隹'],
  课: ['讠', '果'],
  热: ['执', '灬'],
  照: ['日', '召', '灬'],
  点: ['占', '灬'],
  地: ['土', '也'],
  场: ['土', '易'],
  坐: ['亻', '土'],
  城: ['土', '成'],
  钱: ['钅', '浅'],
  钟: ['钅', '中'],
  铁: ['钅', '失'],
  红: ['纟', '工'],
  绿: ['纟', '录'],
  给: ['纟', '合'],
  纸: ['纟', '氏'],
};

function toReadableText(value) {
  if (value === null || value === undefined || typeof value === 'boolean') {
    return '';
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => toReadableText(item))
      .filter(Boolean)
      .join('');
  }
  if (typeof value === 'object') {
    const candidateKeys = [
      'hanzi',
      'chinese',
      'text',
      'word',
      'label',
      'value',
      'meaning',
      'vietnamese',
      'translation',
      'pinyin',
      'category',
      'title',
      'name',
    ];
    for (const key of candidateKeys) {
      if (value[key] !== undefined && value[key] !== null && typeof value[key] !== 'object') {
        const extracted = String(value[key]).trim();
        if (extracted) return extracted;
      }
    }
    for (const key of candidateKeys) {
      if (value[key] !== undefined && value[key] !== null && typeof value[key] === 'object') {
        const extracted = toReadableText(value[key]);
        if (extracted) return extracted;
      }
    }
  }
  return '';
}

function isHanziChar(ch) {
  return /[\u4e00-\u9fff]/.test(ch);
}

function getItemUniqueKey(item, prefix, fallbackIdx) {
  const id = toReadableText(item?.id);
  const hz = toReadableText(item?.hanzi);
  return `${prefix}:${id || `${hz}-${fallbackIdx}`}`;
}

function pickUnseenItem(items, prefix, usedKeys) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const indexed = items.map((item, idx) => ({
    item,
    key: getItemUniqueKey(item, prefix, idx),
  }));
  const unseen = indexed.filter(({ key }) => !usedKeys.has(key));
  const pool = unseen.length > 0 ? unseen : indexed;
  const picked = pool[Math.floor(Math.random() * pool.length)];
  usedKeys.add(picked.key);
  return picked.item;
}

function getRadicalsForSingleChar(ch) {
  if (!ch || !isHanziChar(ch)) return [];
  if (Array.isArray(CHAR_TO_RADICALS[ch]) && CHAR_TO_RADICALS[ch].length > 0) {
    return CHAR_TO_RADICALS[ch].slice(0, 3);
  }
  const matchedCatalog = RADICAL_CATALOG.filter((r) => r.char === ch).map((r) => r.char);
  if (matchedCatalog.length > 0) return matchedCatalog;
  return [ch];
}

function getRadicalMeta(char) {
  const exact = RADICAL_CATALOG.find((item) => item.char === char);
  if (exact) return exact;
  return {
    char,
    name: `Mảnh "${char}"`,
    hint: 'Thành phần cấu tạo chữ Hán',
  };
}

const RADICAL_VARIANT_GROUPS = [
  ['水', '氵'],
  ['心', '忄'],
  ['手', '扌'],
  ['人', '亻'],
  ['言', '讠'],
  ['食', '饣'],
  ['金', '钅'],
  ['糸', '纟'],
  ['刀', '刂'],
  ['火', '灬'],
  ['衣', '衤'],
  ['示', '礻'],
  ['草', '艹'],
];

function getEquivalentRadicals(radicalChar) {
  if (!radicalChar) return [];
  for (const group of RADICAL_VARIANT_GROUPS) {
    if (group.includes(radicalChar)) {
      return group;
    }
  }
  return [radicalChar];
}

function wordHasRadical(item, radicalChar) {
  const hz = toReadableText(item?.hanzi);
  if (!hz || !radicalChar) return false;

  const equivalentSet = new Set(getEquivalentRadicals(radicalChar));
  if (Array.from(hz).some((ch) => equivalentSet.has(ch))) {
    return true;
  }

  const chars = Array.from(hz).filter(isHanziChar);
  return chars.some((ch) =>
    getRadicalsForSingleChar(ch).some((r) => equivalentSet.has(r))
  );
}

function pickTargetRadical(poolRadicals, usedKeys) {
  const list = Array.isArray(poolRadicals) && poolRadicals.length > 0
    ? poolRadicals
    : RADICAL_CATALOG;

  const unseen = list.filter((r) => !usedKeys.has(`rad-target:${r.char}`));
  const candidates = unseen.length > 0 ? unseen : list;

  // Nếu đã dùng hết bộ thủ trong pool, reset nhẹ các key rad-target để xoay vòng đều
  if (unseen.length === 0) {
    for (const r of list) {
      usedKeys.delete(`rad-target:${r.char}`);
    }
  }

  const chosen = candidates[Math.floor(Math.random() * candidates.length)];
  usedKeys.add(`rad-target:${chosen.char}`);
  return chosen;
}

function buildRadarQuestion({ radarMode, vocabPool, allVocab, usedKeys }) {
  const activePool =
    Array.isArray(vocabPool) && vocabPool.length > 0
      ? vocabPool
      : Array.isArray(allVocab) && allVocab.length > 0
        ? allVocab
        : INITIAL_VOCAB;

  const fullBank =
    Array.isArray(allVocab) && allVocab.length > 0 ? allVocab : INITIAL_VOCAB;

  const validActive = activePool.filter((v) =>
    Array.from(toReadableText(v?.hanzi)).some(isHanziChar)
  );
  const validFull = fullBank.filter((v) =>
    Array.from(toReadableText(v?.hanzi)).some(isHanziChar)
  );

  const mergedCandidates = [];
  const seenWords = new Set();
  for (const item of [...validActive, ...validFull, ...INITIAL_VOCAB]) {
    const hz = toReadableText(item?.hanzi);
    if (hz && !seenWords.has(hz)) {
      seenWords.add(hz);
      mergedCandidates.push(item);
    }
  }
  const sourceItems = mergedCandidates.length > 0 ? mergedCandidates : INITIAL_VOCAB;

  if (radarMode === 'find_character') {
    const viableRadicals = RADICAL_CATALOG.filter((rad) =>
      sourceItems.some((item) => wordHasRadical(item, rad.char))
    );

    const chosenRad = pickTargetRadical(viableRadicals, usedKeys);
    const matchingItems = sourceItems.filter((item) => wordHasRadical(item, chosenRad.char));

    const correctItem =
      pickUnseenItem(matchingItems, `rad-match-${chosenRad.char}`, usedKeys) ||
      matchingItems[0] ||
      sourceItems[0];

    const correctHanzi = toReadableText(correctItem?.hanzi) || '喝茶';
    const choices = [
      {
        hanzi: correctHanzi,
        pinyin: toReadableText(correctItem?.pinyin),
        meaning: toReadableText(correctItem?.meaning),
        isCorrect: true,
      },
    ];
    const seenChoices = new Set([correctHanzi]);

    for (const item of shuffleArray(sourceItems)) {
      const hz = toReadableText(item?.hanzi);
      if (hz && !seenChoices.has(hz) && !wordHasRadical(item, chosenRad.char)) {
        seenChoices.add(hz);
        choices.push({
          hanzi: hz,
          pinyin: toReadableText(item?.pinyin),
          meaning: toReadableText(item?.meaning),
          isCorrect: false,
        });
        if (choices.length >= 4) break;
      }
    }

    for (const item of shuffleArray(sourceItems)) {
      if (choices.length >= 4) break;
      const hz = toReadableText(item?.hanzi);
      if (hz && !seenChoices.has(hz)) {
        seenChoices.add(hz);
        choices.push({
          hanzi: hz,
          pinyin: toReadableText(item?.pinyin),
          meaning: toReadableText(item?.meaning),
          isCorrect: false,
        });
      }
    }

    return {
      mode: 'find_character',
      targetRadical: chosenRad,
      hanzi: correctHanzi,
      pinyin: toReadableText(correctItem?.pinyin),
      meaning: toReadableText(correctItem?.meaning),
      category: toReadableText(correctItem?.category) || 'Kho từ vựng',
      choices: shuffleArray(choices).slice(0, 4),
    };
  }

  const chosen = pickUnseenItem(sourceItems, 'rad-scan', usedKeys) || sourceItems[0];
  const hanzi = toReadableText(chosen?.hanzi) || '喝茶';

  const hanziChars = Array.from(hanzi).filter(isHanziChar);
  const charGroups = hanziChars.map((ch, charIdx) => {
    const rawTargets = getRadicalsForSingleChar(ch);
    const targetRadicals =
      rawTargets.length > 0 ? rawTargets : [RADICAL_CATALOG[0].char];
    const targetSet = new Set(targetRadicals);

    const distractors = [];
    for (const radItem of shuffleArray(RADICAL_CATALOG)) {
      if (!targetSet.has(radItem.char) && !distractors.includes(radItem.char)) {
        distractors.push(radItem.char);
        if (distractors.length >= 4) break;
      }
    }

    const tiles = shuffleArray([...targetRadicals, ...distractors]).map((rChar, rIdx) => ({
      id: `c${charIdx}-r${rIdx}-${rChar}`,
      ...getRadicalMeta(rChar),
    }));

    return {
      charIndex: charIdx,
      char: ch,
      targetRadicals,
      tiles,
    };
  });

  return {
    mode: 'scan_radicals',
    hanzi,
    pinyin: toReadableText(chosen?.pinyin),
    meaning: toReadableText(chosen?.meaning),
    category: toReadableText(chosen?.category) || 'Kho từ vựng',
    charGroups,
  };
}

export default function RadicalRadarGame({
  vocabPool = [],
  allVocab = [],
  questionLimit = DEFAULT_GAME_CONFIG.questionLimits.listen,
  onAddScore,
  onChooseOtherMode,
}) {
  const [radarMode, setRadarMode] = useState('scan_radicals');
  const [hidePinyin, setHidePinyin] = useState(true);
  const [hideMeaning, setHideMeaning] = useState(false);

  const [phase, setPhase] = useState('setup');
  const [roundIndex, setRoundIndex] = useState(0);
  const [question, setQuestion] = useState(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);

  const [pickedByChar, setPickedByChar] = useState({});
  const [selectedChoiceIdx, setSelectedChoiceIdx] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');
  const [statusTone, setStatusTone] = useState('neutral');

  const usedKeysRef = useRef(new Set());

  const totalRounds = Math.max(
    1,
    Number(questionLimit) || DEFAULT_GAME_CONFIG.questionLimits.listen || 8
  );

  const loadRound = useCallback(
    (nextIdx) => {
      const nextQ = buildRadarQuestion({
        radarMode,
        vocabPool,
        allVocab,
        usedKeys: usedKeysRef.current,
      });
      setRoundIndex(nextIdx);
      setQuestion(nextQ);
      setPickedByChar({});
      setSelectedChoiceIdx(null);
      setTimeLeft(ROUND_SECONDS);
      setPhase('playing');
      setStatusTone('neutral');
      setStatusMessage(
        nextQ.mode === 'find_character'
          ? `Câu ${nextIdx + 1}/${totalRounds}: Tìm từ/chữ Hán chứa bộ thủ "${nextQ.targetRadical.char}"!`
          : `Câu ${nextIdx + 1}/${totalRounds}: Quét bộ thủ cho từng chữ trong "${nextQ.hanzi}"!`
      );
    },
    [allVocab, radarMode, totalRounds, vocabPool]
  );

  const handleStart = () => {
    usedKeysRef.current = new Set();
    setScore(0);
    setStreak(0);
    setCorrectCount(0);
    loadRound(0);
  };

  const concludeRound = useCallback(
    (isCorrect, customMsg) => {
      if (phase !== 'playing' || !question) return;

      if (isCorrect) {
        const nextStreak = streak + 1;
        const earned = 120 + Math.min(4, nextStreak - 1) * 25;
        playSfx('correct');
        if (question.hanzi) {
          speakChinese(question.hanzi);
        }

        setScore((s) => s + earned);
        setStreak(nextStreak);
        setCorrectCount((c) => c + 1);
        if (typeof onAddScore === 'function') {
          onAddScore(earned);
        }

        setPhase('answered');
        setStatusTone('success');
        setStatusMessage(
          customMsg ||
            `Quét chính xác! ${question.hanzi} (${question.pinyin}) — ${question.meaning} (+${earned} điểm)`
        );
      } else {
        playSfx('wrong');
        setStreak(0);
        setPhase('answered');
        setStatusTone('error');
        setStatusMessage(
          customMsg ||
            `Chưa khớp bộ thủ! Đáp án: ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
        );
      }
    },
    [onAddScore, phase, question, streak]
  );

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(id);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'playing' || timeLeft > 0 || !question) return;
    concludeRound(
      false,
      `Hết giờ! Đáp án: ${question.hanzi} (${question.pinyin}) — ${question.meaning}`
    );
  }, [concludeRound, phase, question, timeLeft]);

  const handleToggleCharRadical = (charIndex, radChar) => {
    if (phase !== 'playing' || question?.mode !== 'scan_radicals') return;
    setPickedByChar((prev) => {
      const current = Array.isArray(prev[charIndex]) ? prev[charIndex] : [];
      const nextList = current.includes(radChar)
        ? current.filter((c) => c !== radChar)
        : [...current, radChar];
      return {
        ...prev,
        [charIndex]: nextList,
      };
    });
  };

  const handleConfirmScan = useCallback(() => {
    if (phase !== 'playing' || question?.mode !== 'scan_radicals') return;

    const groups = question.charGroups || [];
    const allCharsMatched = groups.every((grp) => {
      const expectedSet = new Set(grp.targetRadicals);
      const chosenSet = new Set(pickedByChar[grp.charIndex] || []);
      return (
        expectedSet.size === chosenSet.size &&
        Array.from(expectedSet).every((ch) => chosenSet.has(ch))
      );
    });

    const summaryText = groups
      .map((grp) => `${grp.char} [${grp.targetRadicals.join(' ')}]`)
      .join(' • ');

    if (allCharsMatched) {
      concludeRound(
        true,
        `Quét chuẩn xác từng chữ! ${summaryText} (${question.hanzi} — ${question.meaning})`
      );
    } else {
      concludeRound(
        false,
        `Chưa khớp hết các chữ! Đáp án từng chữ của "${question.hanzi}": ${summaryText}`
      );
    }
  }, [concludeRound, phase, pickedByChar, question]);

  const handlePickCharacterChoice = useCallback(
    (idx) => {
      if (phase !== 'playing' || question?.mode !== 'find_character') return;
      const opt = question?.choices?.[idx];
      if (!opt) return;
      setSelectedChoiceIdx(idx);
      concludeRound(
        Boolean(opt.isCorrect),
        opt.isCorrect
          ? `Chính xác! "${opt.hanzi}" (${opt.pinyin}) chứa bộ thủ "${question.targetRadical.char}" (${question.targetRadical.name})`
          : `Chưa đúng! "${question.hanzi}" (${question.pinyin}) là đáp án chứa bộ thủ "${question.targetRadical.char}"`
      );
    },
    [concludeRound, phase, question]
  );

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.repeat || phase !== 'playing' || !question) return;

      if (question.mode === 'scan_radicals' && e.key === 'Enter') {
        e.preventDefault();
        handleConfirmScan();
        return;
      }

      if (question.mode === 'find_character') {
        const pressed = String(e.key || '').toUpperCase();
        const idxA = OPTION_LABELS.indexOf(pressed);
        const idxN = ['1', '2', '3', '4'].indexOf(pressed);
        const targetIdx = idxA !== -1 ? idxA : idxN;
        if (targetIdx !== -1 && question.choices?.[targetIdx]) {
          e.preventDefault();
          handlePickCharacterChoice(targetIdx);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleConfirmScan, handlePickCharacterChoice, phase, question]);

  const handleNext = () => {
    const nextIdx = roundIndex + 1;
    if (nextIdx >= totalRounds) {
      playSfx('powerup');
      fireCelebration();
      setPhase('finished');
      return;
    }
    loadRound(nextIdx);
  };

  if (phase === 'setup') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
            <Radar className="w-4 h-4 text-amber-500" />
            <span>Sân khấu trình chiếu • Máy Quét Bộ Thủ</span>
          </div>
          <h2 className="text-2xl font-black text-indigo-950">
            Mổ xẻ cấu tạo &amp; bộ thủ theo từng chữ Hán
          </h2>
          <p className="text-sm text-slate-500">
            Với từ có nhiều chữ Hán, mỗi chữ được tách riêng khu vực quét bộ thủ để học sinh nhận diện rõ từng chữ.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setRadarMode('scan_radicals')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              radarMode === 'scan_radicals'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">Quét bộ thủ từng chữ Hán</div>
            <div
              className={`text-xs mt-0.5 ${
                radarMode === 'scan_radicals' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Mỗi chữ trong từ có cụm mảnh bộ thủ riêng để chọn
            </div>
          </button>

          <button
            type="button"
            onClick={() => setRadarMode('find_character')}
            className={`p-4 rounded-2xl border-2 text-left transition cursor-pointer ${
              radarMode === 'find_character'
                ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                : 'bg-slate-50 border-slate-200 text-slate-800 hover:border-indigo-300'
            }`}
          >
            <div className="font-extrabold text-base">Tìm từ chứa bộ thủ mục tiêu</div>
            <div
              className={`text-xs mt-0.5 ${
                radarMode === 'find_character' ? 'text-indigo-100' : 'text-slate-500'
              }`}
            >
              Cho 1 bộ thủ, tìm từ Hán chứa bộ thủ đó (phím 1–4)
            </div>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hideMeaning ? 'Đang ẩn nghĩa Việt' : 'Đang hiện nghĩa Việt'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
            <span>{hidePinyin ? 'Đang ẩn Pinyin' : 'Đang hiện Pinyin'}</span>
          </button>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <Play className="w-4 h-4" />
            <span>Khởi động Máy Quét ({totalRounds} câu)</span>
          </button>
        </div>
      </div>
    );
  }

  if (phase === 'finished') {
    return (
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-indigo-100 shadow-sm space-y-6 text-center">
        <div className="w-16 h-16 rounded-3xl bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
          <Trophy className="w-9 h-9" />
        </div>
        <div className="space-y-1">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-600">
            Hoàn tất quét bộ thủ
          </div>
          <h2 className="text-2xl sm:text-3xl font-black text-indigo-950">
            Tổng điểm: {score} điểm
          </h2>
          <p className="text-sm text-slate-600">
            Quét đúng <strong>{correctCount}/{totalRounds}</strong> lượt
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Chơi lại</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="px-5 py-3 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-bold transition cursor-pointer"
          >
            Đổi chế độ quét
          </button>

          {typeof onChooseOtherMode === 'function' && (
            <button
              type="button"
              onClick={onChooseOtherMode}
              className="px-5 py-3 rounded-2xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-sm font-bold transition cursor-pointer"
            >
              Chọn trò chơi khác
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-3xl p-5 sm:p-7 border border-indigo-100 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-indigo-600">
          <ScanSearch className="w-4 h-4 text-amber-500" />
          <span>
            Câu {roundIndex + 1} / {totalRounds} • Điểm: {score} • Chuỗi đúng: {streak}
          </span>

          {phase === 'playing' && (
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-xs font-black ${
                timeLeft <= 5
                  ? 'bg-rose-100 text-rose-700 border-rose-300 animate-pulse'
                  : 'bg-sky-50 text-sky-700 border-sky-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{timeLeft}s</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setHideMeaning((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hideMeaning ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hideMeaning ? 'Hiện nghĩa' : 'Ẩn nghĩa'}</span>
          </button>

          <button
            type="button"
            onClick={() => setHidePinyin((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            {hidePinyin ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>{hidePinyin ? 'Hiện Pinyin' : 'Ẩn Pinyin'}</span>
          </button>

          <button
            type="button"
            onClick={() => setPhase('setup')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Cài đặt</span>
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-bold border ${
            statusTone === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : statusTone === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-indigo-50/70 border-indigo-100 text-indigo-900'
          }`}
        >
          {statusMessage}
        </div>
      )}

      <div className="rounded-3xl bg-gradient-to-br from-indigo-950 via-slate-900 to-indigo-900 text-white p-6 flex flex-col items-center text-center space-y-2 shadow-xs">
        <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
          Chủ đề: {question?.category}
        </div>

        {question?.mode === 'find_character' ? (
          <>
            <div className="w-24 h-24 rounded-3xl bg-white/10 border-2 border-amber-400/70 flex items-center justify-center text-5xl font-black text-amber-300 my-1">
              {question?.targetRadical?.char}
            </div>
            <div className="text-lg font-black text-white">
              {question?.targetRadical?.name}
            </div>
            <div className="text-xs text-indigo-200">
              {question?.targetRadical?.hint}
            </div>
          </>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-center gap-3 py-1">
              {question?.charGroups?.map((grp) => (
                <div
                  key={`hero-ch-${grp.charIndex}`}
                  className="px-4 py-2 rounded-2xl bg-white/10 border border-amber-300/50 text-4xl sm:text-5xl font-black text-amber-300"
                >
                  {grp.char}
                </div>
              ))}
            </div>
            {(!hidePinyin || phase === 'answered') && question?.pinyin && (
              <div className="text-sm font-bold text-sky-300">{question.pinyin}</div>
            )}
            {(!hideMeaning || phase === 'answered') && question?.meaning && (
              <div className="text-base font-bold text-indigo-100">{question.meaning}</div>
            )}
          </>
        )}

        {question?.hanzi && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => speakChinese(question.hanzi)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold transition cursor-pointer"
            >
              <Volume2 className="w-4 h-4" />
              <span>Nghe phát âm</span>
            </button>
          </div>
        )}
      </div>

      {question?.mode === 'scan_radicals' ? (
        <div className="space-y-4">
          <div
            className={`grid gap-4 ${
              (question?.charGroups?.length || 1) >= 2
                ? 'grid-cols-1 md:grid-cols-2'
                : 'grid-cols-1'
            }`}
          >
            {question?.charGroups?.map((grp) => {
              const currentPicked = pickedByChar[grp.charIndex] || [];
              return (
                <div
                  key={`grp-${grp.charIndex}`}
                  className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="w-9 h-9 rounded-xl bg-indigo-600 text-white text-lg font-black flex items-center justify-center">
                        {grp.char}
                      </span>
                      <div>
                        <div className="text-xs font-extrabold uppercase tracking-wider text-indigo-900">
                          Chữ thứ {grp.charIndex + 1}: &ldquo;{grp.char}&rdquo;
                        </div>
                        <div className="text-[11px] font-semibold text-slate-500">
                          Đã chọn: {currentPicked.length > 0 ? currentPicked.join(', ') : 'chưa chọn'}
                        </div>
                      </div>
                    </div>

                    {phase === 'answered' && (
                      <span className="text-xs font-extrabold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-lg">
                        Đáp án: {grp.targetRadicals.join(' • ')}
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {grp.tiles.map((tile) => {
                      const isPicked = currentPicked.includes(tile.char);
                      const isTarget = grp.targetRadicals.includes(tile.char);

                      let tileClass =
                        'bg-white hover:bg-indigo-50 border-slate-200 text-indigo-950';
                      if (phase === 'answered') {
                        if (isTarget) {
                          tileClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
                        } else if (isPicked) {
                          tileClass = 'bg-rose-50 border-rose-400 text-rose-900';
                        } else {
                          tileClass = 'bg-white border-slate-200 text-slate-400 opacity-70';
                        }
                      } else if (isPicked) {
                        tileClass = 'bg-indigo-600 border-indigo-600 text-white shadow-2xs';
                      }

                      return (
                        <button
                          key={tile.id}
                          type="button"
                          disabled={phase !== 'playing'}
                          onClick={() => handleToggleCharRadical(grp.charIndex, tile.char)}
                          className={`rounded-xl border-2 p-2.5 text-left transition ${
                            phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
                          } ${tileClass}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xl font-black">{tile.char}</span>
                            {phase === 'answered' && isTarget && (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                            )}
                            {phase === 'answered' && isPicked && !isTarget && (
                              <XCircle className="w-4 h-4 text-rose-500 shrink-0" />
                            )}
                          </div>
                          <div
                            className={`text-[11px] font-bold mt-0.5 truncate ${
                              phase === 'playing' && isPicked ? 'text-indigo-100' : 'text-slate-600'
                            }`}
                          >
                            {tile.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {phase === 'playing' && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleConfirmScan}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-extrabold shadow transition cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Xác nhận quét các chữ (Enter)</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {question?.choices?.map((opt, idx) => {
            const isChosen = selectedChoiceIdx === idx;
            let cardClass =
              'bg-slate-50 hover:bg-indigo-50 border-slate-200 text-indigo-950';

            if (phase === 'answered') {
              if (opt.isCorrect) {
                cardClass = 'bg-emerald-50 border-emerald-500 text-emerald-950';
              } else if (isChosen) {
                cardClass = 'bg-rose-50 border-rose-400 text-rose-900';
              } else {
                cardClass = 'bg-slate-50 border-slate-200 text-slate-400 opacity-70';
              }
            }

            return (
              <button
                key={`rad-choice-${idx}`}
                type="button"
                disabled={phase !== 'playing'}
                onClick={() => handlePickCharacterChoice(idx)}
                className={`rounded-2xl border-2 p-4 text-left transition flex items-center justify-between gap-3 ${
                  phase === 'playing' ? 'cursor-pointer' : 'cursor-default'
                } ${cardClass}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-8 h-8 rounded-xl bg-indigo-600 text-white text-xs font-black flex items-center justify-center shrink-0">
                    {OPTION_LABELS[idx]}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xl font-black truncate">{opt.hanzi}</div>
                    {(!hidePinyin || phase === 'answered') && opt.pinyin && (
                      <div className="text-xs font-bold text-sky-700 truncate">
                        {opt.pinyin}
                      </div>
                    )}
                    {(!hideMeaning || phase === 'answered') && opt.meaning && (
                      <div className="text-xs text-slate-600 truncate">{opt.meaning}</div>
                    )}
                  </div>
                </div>

                {phase === 'answered' && opt.isCorrect && (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
                {phase === 'answered' && isChosen && !opt.isCorrect && (
                  <XCircle className="w-5 h-5 text-rose-500 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {phase === 'answered' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleNext}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-extrabold shadow transition cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
            <span>
              {roundIndex + 1 >= totalRounds
                ? 'Xem kết quả chung cuộc'
                : 'Câu hỏi tiếp theo'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}