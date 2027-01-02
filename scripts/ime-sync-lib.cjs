// نتیجهٔ runSync را به «خطای واقعی» و «نمادِ بدون معامله در بازه» تقسیم می‌کند.
// نمادهای کم‌معامله (مثل مبارکه در ورق گرم) ممکن است در ۷ روز اخیر معامله‌ای نداشته باشند؛ این خطا نیست و نباید اجرای زمان‌بندی را «ناموفق» کند.
const IDLE = 'ime_trade_not_found_for_symbol';
function partitionFailed(failed) {
  const list = Array.isArray(failed) ? failed : [];
  return {
    hard: list.filter((f) => f && f.error !== IDLE),
    idle: list.filter((f) => f && f.error === IDLE).map((f) => f.id),
  };
}
module.exports = { partitionFailed, IDLE };
