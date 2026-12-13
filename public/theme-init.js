// ตั้งธีมก่อน paint ครั้งแรก กันจอแวบขาว (FOUC) ตอนเปิดโหมดมืด
// แยกออกจาก index.html เพื่อให้ CSP ใช้ script-src 'self' ได้โดยไม่ต้องเปิด 'unsafe-inline'
;(function () {
  try {
    var saved = localStorage.getItem('panchumchon-theme')
    var dark = saved === 'dark'
    if (saved === 'system') {
      dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
    }
    if (dark) document.documentElement.classList.add('dark')
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light'
  } catch (e) {
    /* localStorage ถูกบล็อก — ใช้โหมดสว่าง */
  }
})()
