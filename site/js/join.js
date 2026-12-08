// The Join page's new sign-up (Ben approved the mock-up, Dec 7 2026; built with the Union App session).
// Step 1 = the form on the page; Step 2 = PayPal's OWN Subscribe button (JavaScript SDK, intent=subscription, vault=true),
// set to the chosen plan. ⛔ No card fields of our own: the money goes straight to the Local's PayPal, the site never sees a card.
// Everything comes from the Union App's public document publicAgencies/join, read signed out like the other feeds:
//   { sandbox, clientId, plans: { regular, retired }, prices: { regular, retired }, sites: { '<agency name>': [{ id, name }] }, updatedAt }
// No document, a failed read, or a practice (sandbox) document on the public site = the old PayPal cards stay (.jn-old).
// A practice document shows the new form only on this PC (127.0.0.1 / localhost). Preview with made-up data, this PC only: ?join=sample
// (no PayPal button then, just a stand-in box).
// On PayPal's approval the form goes as JSON to the forms receiver + '/join'; 200 {ok:true} = thank-you, anything else = the
// app's error + "Your payment is safe. Please call …" (PayPal has already taken the first month).
(function () {
  var form = document.getElementById('jn'), old = document.querySelector('.jn-old'), done = document.querySelector('.jn-done');
  if (!form || !old) return;
  var LOCAL = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  var SAMPLE = LOCAL && /[?&]join=sample\b/.test(location.search);
  var DOC = 'https://firestore.googleapis.com/v1/projects/' + (window.L1776_FIREBASE_PROJECT || 'liuna-local-1776') + '/databases/(default)/documents/publicAgencies/join';
  var ENDPOINT = window.L1776_FORMS_URL || '';
  var PHONE = ' Your payment is safe. Please call 1 (800) 569-5861.';
  var el = form.elements, cfg = null, rendered = false, sending = false;
  var $ = function (s) { return form.querySelector(s); };
  var msg = $('.form-msg'), box = $('.jn-paypal');

  function unwrap(v) {
    if (v == null) return null;
    if ('stringValue' in v) return v.stringValue;
    if ('booleanValue' in v) return v.booleanValue;
    if ('integerValue' in v) return Number(v.integerValue);
    if ('doubleValue' in v) return Number(v.doubleValue);
    if ('timestampValue' in v) return v.timestampValue;
    if ('mapValue' in v) { var o = {}, f = v.mapValue.fields || {}; for (var k in f) o[k] = unwrap(f[k]); return o; }
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(unwrap);
    return null;
  }
  var SAMPLE_DOC = { sandbox: true, clientId: '', plans: { regular: 'P-SAMPLE-REGULAR', retired: 'P-SAMPLE-RETIRED' }, prices: { regular: '58.50', retired: '29.25' },
    sites: { 'Louisiana National Guard': [{ id: 's1', name: 'JFHQ, New Orleans' }, { id: 's2', name: '159th Fighter Wing, Belle Chasse' }, { id: 's3', name: 'Camp Beauregard, Pineville' }] } };

  // hold the old cards back while we look (a quick read); whichever applies then shows
  old.classList.add('jn-wait');
  function useOld() { form.hidden = true; old.classList.remove('jn-wait'); old.hidden = false; }
  function load() {
    if (SAMPLE) return Promise.resolve(SAMPLE_DOC);
    var ctl = window.AbortController ? new AbortController() : null, timer = setTimeout(function () { if (ctl) ctl.abort(); }, 5000);
    return fetch(DOC, ctl ? { signal: ctl.signal, cache: 'no-store' } : { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { clearTimeout(timer); return d && d.fields ? unwrap({ mapValue: { fields: d.fields } }) : null; })
      .catch(function () { clearTimeout(timer); return null; });
  }
  load().then(function (d) {
    var ready = d && d.plans && d.plans.regular && d.plans.retired && (SAMPLE || d.clientId);
    if (!ready || (d.sandbox && !LOCAL)) return useOld();
    cfg = d; start();
  });

  var kind = function () { return el.kind.value === 'retired' ? 'retired' : 'regular'; };
  var tv = function (n) { return (el[n].value || '').trim(); };
  // the agency's name as the app keys its work sites: a state's code → "<State> National Guard"; PEC and TARC by their own names
  function agencyName() {
    var v = el.agency.value, o = el.agency.options[el.agency.selectedIndex];
    if (!v) return '';
    if (v === 'ARNG-PEC') return 'Professional Education Center';
    if (v === 'ARNG-TARC') return 'NGB ARNG J1';
    return o.text.replace(/ (Army|Air) National Guard$/, '') + ' National Guard';
  }
  function sitesFor() { var s = cfg.sites && cfg.sites[agencyName()]; return Array.isArray(s) ? s.filter(function (x) { return x && x.name; }) : []; }
  var TYPED = '_typed';
  function fillSites() {
    var list = sitesFor(), sel = el._site;
    sel.length = 1;
    list.forEach(function (s) { var o = document.createElement('option'); o.value = s.id || s.name; o.textContent = s.name; sel.appendChild(o); });
    var o = document.createElement('option'); o.value = TYPED; o.textContent = 'Not Listed: Type It'; sel.appendChild(o);
    form.querySelectorAll('[data-site="list"]').forEach(function (x) { x.hidden = !list.length; });
    showTyped();
  }
  function showTyped() {
    var hasList = !form.querySelector('[data-site="list"]').hidden;
    $('[data-site="type"]').hidden = hasList && el._site.value !== TYPED;
  }
  // the work site as sent: { name, id } (id only when picked from the agency's list)
  function site() {
    var hasList = !form.querySelector('[data-site="list"]').hidden, v = el._site.value;
    if (hasList && v && v !== TYPED) { var o = el._site.options[el._site.selectedIndex]; return { name: o.textContent, id: v }; }
    if (hasList && v !== TYPED) return { name: '', id: '' };
    return { name: tv('_siteTyped'), id: '' };
  }
  function valid() {
    if (!el.agency.value || !site().name) return false;
    var need = ['firstName', 'lastName', 'email', 'phone', 'street', 'city', 'state'];
    for (var i = 0; i < need.length; i++) if (!tv(need[i])) return false;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(tv('email'))) return false;
    if (!/^\d{5}(-?\d{4})?$/.test(tv('zip'))) return false;   // 5 digits, ZIP+4 allowed
    return el.terms.checked;
  }

  function start() {
    old.hidden = true; old.classList.remove('jn-wait'); form.hidden = false;
    ['regular', 'retired'].forEach(function (k) { var p = cfg.prices && cfg.prices[k], b = form.querySelector('[data-price="' + k + '"]'); if (p && b) b.textContent = '$' + p; });
    if (cfg.sandbox) { var s = document.createElement('p'); s.className = 'jn-step jn-practice'; s.textContent = 'Practice Mode (PayPal Sandbox): No Real Money Moves'; form.insertBefore(s, form.firstChild); }
    fillSites();
    form.addEventListener('input', update); form.addEventListener('change', function (e) { if (e.target === el.agency) fillSites(); if (e.target === el._site) showTyped(); update(); });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    update();
  }
  function update() {
    form.querySelectorAll('.jn-pick .join-card').forEach(function (c) { c.classList.toggle('on', c.querySelector('input').checked); });
    var ok = valid() && !sending;
    $('[data-pay="wait"]').hidden = ok; box.hidden = !ok;
    if (ok && !rendered) { rendered = true; paypalButton(); }
  }

  // PayPal's own button, drawn by PayPal's script (loaded only once the form is complete)
  function paypalButton() {
    if (SAMPLE) { box.innerHTML = '<div class="jn-stand">PayPal&rsquo;s own Subscribe button goes here<small>Sample preview: no PayPal on this page.</small></div>'; return; }
    var s = document.createElement('script');
    // ⛔ no PayPal Credit or Pay Later (Ben, Dec 7 2026: "I don't want to offer anyone a credit option to subscribe"): PayPal + Debit or Credit Card only
    s.src = 'https://www.paypal.com/sdk/js?client-id=' + encodeURIComponent(cfg.clientId) + '&vault=true&intent=subscription&components=buttons&disable-funding=credit,paylater';
    s.onload = function () {
      if (!window.paypal || !window.paypal.Buttons) return failLoad();
      window.paypal.Buttons({
        style: { layout: 'vertical', shape: 'rect', color: 'gold', label: 'subscribe' },
        onClick: function (d, actions) { return valid() ? actions.resolve() : actions.reject(); },
        createSubscription: function (d, actions) {
          return actions.subscription.create({
            plan_id: cfg.plans[kind()],
            subscriber: { name: { given_name: tv('firstName'), surname: tv('lastName') }, email_address: tv('email') },
            application_context: { brand_name: 'LIUNA Local 1776', shipping_preference: 'NO_SHIPPING' }
          });
        },
        onApprove: function (d) { send(d.subscriptionID); },
        onError: function () { say('Sorry, PayPal could not finish. Nothing was sent to Local 1776. Please try again, or call 1 (800) 569-5861.', 'err'); }
      }).render(box).catch(failLoad);
    };
    s.onerror = failLoad;
    document.head.appendChild(s);
  }
  function failLoad() { rendered = false; useOld(); }
  function say(t, k) { msg.textContent = t; msg.className = 'form-msg' + (k ? ' ' + k : ''); }

  function send(subId) {
    sending = true; update();
    form.querySelectorAll('fieldset').forEach(function (f) { f.disabled = true; });
    say('Sending your application…');
    var st = site();
    var data = { kind: kind(), agency: el.agency.value, workSite: st.name, workSiteId: st.id,
      firstName: tv('firstName'), lastName: tv('lastName'), goesBy: tv('goesBy'), email: tv('email'), phone: tv('phone'),
      street: tv('street'), city: tv('city'), state: tv('state'), zip: tv('zip'),
      stateZip: tv('state') + ' ' + tv('zip'),   // also the old one-field form until the app's new receiver is live (Dec 7 2026); the app says when to drop it
      textOk: el.textOk.checked, terms: true,
      subscriptionId: subId || '', website: el.website.value };
    var fail = function (t) {
      form.querySelectorAll('fieldset').forEach(function (f) { f.disabled = false; });
      $('[data-pay="wait"]').hidden = true; box.hidden = true;   // PayPal already took the first month: no second button
      say((t || 'Sorry, your application did not go through.') + PHONE, 'err');
    };
    if (!ENDPOINT) return fail('');
    fetch(ENDPOINT + '/join', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (b) { return { ok: r.ok && b && b.ok, b: b || {} }; }); })
      .then(function (x) {
        if (!x.ok) return fail(typeof x.b.error === 'string' ? x.b.error : '');
        form.hidden = true; done.hidden = false; done.scrollIntoView({ block: 'center', behavior: 'smooth' });
      })
      .catch(function () { fail(''); });
  }
})();
