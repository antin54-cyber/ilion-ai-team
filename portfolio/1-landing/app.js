// Навчальний приклад: перевірка форми й відповідь залежно від робочого часу (Київ).
(function () {
  var forma = document.getElementById('forma');
  var err = document.getElementById('err');
  var ok = document.getElementById('ok');

  function chystyiTel(s) { return (s || '').replace(/[^\d+]/g, ''); }
  function telDobryi(s) { return /^(\+?380|0)\d{9}$/.test(chystyiTel(s)); }

  // Чи зараз робочий час майстерні: пн–сб 10:00–19:00 за Києвом.
  function robochyiChas(data) {
    var chastyny = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Kyiv', weekday: 'short', hour: '2-digit', hour12: false
    }).formatToParts(data || new Date());
    var den = '', hod = 0;
    chastyny.forEach(function (p) {
      if (p.type === 'weekday') den = p.value;
      if (p.type === 'hour') hod = parseInt(p.value, 10);
    });
    return den !== 'Sun' && hod >= 10 && hod < 19;
  }

  forma.addEventListener('submit', function (e) {
    e.preventDefault();
    var imya = forma.imya.value.trim();
    var tel = forma.tel.value;
    forma.imya.removeAttribute('aria-invalid');
    forma.tel.removeAttribute('aria-invalid');
    if (!imya) { forma.imya.setAttribute('aria-invalid', 'true'); err.textContent = 'Вкажіть, як до вас звертатися.'; forma.imya.focus(); return; }
    if (!telDobryi(tel)) { forma.tel.setAttribute('aria-invalid', 'true'); err.textContent = 'Перевірте номер: потрібен український, наприклад +380 67 123 45 67.'; forma.tel.focus(); return; }
    err.textContent = '';
    document.getElementById('ok-imya').textContent = imya;
    document.getElementById('ok-tekst').textContent = robochyiChas()
      ? 'Передзвонимо протягом 15 хвилин.'
      : 'Зараз майстерня зачинена — передзвонимо завтра після 10:00.';
    forma.hidden = true;
    ok.hidden = false;
  });

  window.__spytsya = { telDobryi: telDobryi, robochyiChas: robochyiChas };
})();
