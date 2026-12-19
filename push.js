// Tu Edificio al Día — avisos en el celular (notificaciones web).
// La app (adentro del iframe) le pasa a esta página la configuración pública de Firebase cuando la persona entra.
// Esta página muestra abajo "Activar avisos": el permiso del navegador se tiene que pedir con un toque en la página
// (no dentro del iframe), y en iPhone solo funciona si la app se abrió desde el ícono de la pantalla de inicio.
// Con el permiso, Firebase entrega el identificador de este celular y se lo devolvemos a la app, que lo guarda.
(function () {
  var FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
  var app = null, cfg = null, banner = null, cargado = null;
  var POSPONER = 'eda-push-pospuesto';

  function deGoogle(o) { try { var h = new URL(o).hostname; return /(^|\.)googleusercontent\.com$|^script\.google\.com$/.test(h); } catch (e) { return false; } }
  function enviar(m) { try { if (app) app.postMessage(m, '*'); } catch (e) {} }
  function estado(e, extra) { var m = { t: 'eda-push-estado', estado: e }; if (extra) m.error = extra; enviar(m); }
  function soporta() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function esIOS() { return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  function instalada() { return (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true; }
  function pospuesto() { try { var t = +localStorage.getItem(POSPONER) || 0; return Date.now() - t < 7 * 864e5; } catch (e) { return false; } }

  function script(src) { return new Promise(function (ok, mal) { var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { mal(new Error('No se pudo cargar ' + src)); }; document.head.appendChild(s); }); }
  function firebaseListo() {
    if (!cargado) cargado = script(FB + 'firebase-app-compat.js').then(function () { return script(FB + 'firebase-messaging-compat.js'); });
    return cargado;
  }
  function obtener() {
    return firebaseListo().then(function () {
      if (!firebase.apps.length) firebase.initializeApp(cfg.cfg);
      return navigator.serviceWorker.register('/sw.js', { scope: '/' });
    }).then(function (reg) {
      return navigator.serviceWorker.ready.then(function () { return firebase.messaging().getToken({ vapidKey: cfg.vapidKey, serviceWorkerRegistration: reg }); });
    }).then(function (tok) {
      if (!tok) throw new Error('Firebase no entregó el identificador.');
      enviar({ t: 'eda-push-token', token: tok, agente: navigator.userAgent.slice(0, 150) });
    }).catch(function (err) { estado('error', String(err && err.message || err).slice(0, 200)); });
  }

  function quitarBanner() { if (banner) { banner.remove(); banner = null; } }
  function mostrarBanner() {
    if (banner) return;
    banner = document.createElement('div');
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-label', 'Avisos en este celular');
    banner.style.cssText = 'position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:10;background:#fff;color:#201e1d;border:1px solid #cfcac6;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.18);padding:14px 16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap;font:16px Georgia,serif;max-width:620px;margin:0 auto';
    banner.innerHTML = '<span style="flex:1;min-width:200px">&#128276; Recibí en este celular los avisos de tu edificio: paquetes, comunicados y pagos.</span>'
      + '<button type="button" data-a="si" style="font:inherit;padding:9px 16px;border:0;border-radius:6px;background:#006786;color:#fff;cursor:pointer">Activar</button>'
      + '<button type="button" data-a="no" style="font:inherit;padding:9px 12px;border:0;background:none;color:#555;cursor:pointer">Ahora no</button>';
    banner.addEventListener('click', function (e) {
      var a = e.target && e.target.getAttribute && e.target.getAttribute('data-a');
      if (a === 'no') { try { localStorage.setItem(POSPONER, String(Date.now())); } catch (x) {} quitarBanner(); estado('pospuesto'); }
      if (a === 'si') {
        quitarBanner();
        // El pedido de permiso tiene que salir de este toque.
        Notification.requestPermission().then(function (p) {
          if (p === 'granted') obtener(); else estado(p === 'denied' ? 'bloqueado' : 'pospuesto');
        });
      }
    });
    document.body.appendChild(banner);
  }

  // Solo la app que esta misma página tiene adentro (el iframe #app), servida por Apps Script o por /app/ de este sitio.
  // Antes se aceptaba cualquier *.googleusercontent.com: otra app de Apps Script podía abrir esta página y cambiar la
  // suscripción de avisos (pentest 19/12/2026). Además /app/ (mismo sitio) quedaba afuera y no podía activar los avisos.
  function deMiApp(e) { var f = document.getElementById('app'); return !!f && e.source === f.contentWindow && (deGoogle(e.origin) || e.origin === location.origin); }
  addEventListener('message', function (e) {
    if (!deMiApp(e)) return;
    var d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.t === 'eda-push-cfg') {
      app = e.source; cfg = d;
      if (!soporta()) { estado(esIOS() && !instalada() ? 'ios-instalar' : 'no-soporta'); return; }
      if (Notification.permission === 'denied') { estado('bloqueado'); return; }
      if (Notification.permission === 'granted') { obtener(); return; }
      if (pospuesto()) { estado('pospuesto'); return; }
      mostrarBanner(); estado('pedir');
    }
    if (d.t === 'eda-push-mostrar' && cfg) {
      app = e.source;
      try { localStorage.removeItem(POSPONER); } catch (x) {}
      if (soporta() && Notification.permission === 'default') { mostrarBanner(); estado('pedir'); }
      else if (soporta() && Notification.permission === 'granted') obtener();
    }
  });
})();
