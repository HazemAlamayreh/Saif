(() => {
  'use strict';
  const config = window.lmsProgressConfig;
  const online = Boolean(config?.url && config?.publishableKey);
  const localKey = profile => 'amyreh-progress-v1-' + profile + '-';
  const names = {saif: 'Saif', sanad: 'Sanad', parent: 'Parent'};
  const routes = {saif: 'saif.html', sanad: 'sanad.html', parent: 'parent.html'};
  const validRoles = Object.keys(routes);
  let session = null;
  let role = null;
  let socket;
  let sending = false;

  function read(prefix) {
    const rows = [];
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue;
      try {
        const row = JSON.parse(localStorage.getItem(key));
        if (row) rows.push(row);
      } catch {
        // An unreadable event does not block the rest of the history.
      }
    }
    return rows;
  }

  function notice(text) {
    let box = document.getElementById('progress-sync-status');
    if (!box) {
      box = document.createElement('p');
      box.id = 'progress-sync-status';
      box.setAttribute('role', 'status');
      box.style.cssText = 'position:fixed;bottom:0;right:1rem;margin:0;max-width:90vw;padding:.5rem .75rem;background:#154f41;color:white;z-index:1000;border-radius:.4rem;font:14px/1.4 Arial,sans-serif';
      document.body.append(box);
    }
    box.hidden = !text;
    box.textContent = text;
  }

  const ready = online ? initialize() : Promise.resolve(null);

  async function initialize() {
    const {createClient} = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/+esm');
    socket = createClient(config.url, config.publishableKey);
    const auth = await socket.auth.getSession();
    if (auth.error) throw auth.error;
    session = auth.data.session;
    if (!session) return null;
    const access = await socket.from('family_lms_access').select('profile').eq('user_id', session.user.id).maybeSingle();
    if (access.error) throw access.error;
    role = access.data?.profile || null;
    if (role) {
      flush();
      window.addEventListener('online', flush);
      setInterval(flush, 15000);
    }
    return role;
  }

  function pendingKey() {
    return 'amyreh-pending-v1-' + session.user.id + '-';
  }

  async function flush() {
    if (sending || !session || (role !== 'saif' && role !== 'sanad')) return;
    const rows = read(pendingKey()).slice(0, 100);
    if (!rows.length) return;
    sending = true;
    try {
      const {error} = await socket.from('family_lms_progress').upsert(rows, {
        onConflict: 'id', ignoreDuplicates: true
      });
      if (error) throw error;
      for (const row of rows) localStorage.removeItem(pendingKey() + row.id);
      const remaining = read(pendingKey());
      notice(remaining.length ? 'Progress saved here. More updates are waiting to sync.' : 'Progress synced to Parent.');
      if (!remaining.length) setTimeout(() => {
        const box = document.getElementById('progress-sync-status');
        if (box?.textContent === 'Progress synced to Parent.') notice('');
      }, 3500);
    } catch {
      notice('Progress saved on this device. Sync will retry automatically.');
    } finally {
      sending = false;
    }
  }

  async function record(profile, kind, subject, activity, results, completed = true) {
    const row = {
      id: crypto.randomUUID(), learner: profile, kind, subject, activity,
      answers: results, completed, happened_at: new Date().toISOString()
    };
    try {
      const who = await ready;
      if (online && who !== profile) {
        notice('Sign in as the learner to sync this activity.');
        return;
      }
      const key = online ? pendingKey() : localKey(profile);
      localStorage.setItem(key + row.id, JSON.stringify(row));
      window.dispatchEvent(new Event('lmsprogress'));
      if (online) flush();
    } catch {
      notice('Progress could not be saved. Check your connection and browser storage.');
    }
  }

  async function load(profile) {
    if (!online) return read(localKey(profile));
    if (await ready !== 'parent') throw new Error('Sign in to open Parent.');
    const all = [];
    for (let start = 0; ; start += 500) {
      const {data, error} = await socket.from('family_lms_progress').select('*')
        .eq('learner', profile).order('happened_at').order('id').range(start, start + 499);
      if (error) throw error;
      all.push(...data);
      if (data.length < 500) return all;
    }
  }

  function signOutButton() {
    if (!role || document.getElementById('progress-sign-out')) return;
    const link = document.createElement('button');
    link.type = 'button';
    link.id = 'progress-sign-out';
    link.textContent = 'Sign out';
    link.style.cssText = 'position:fixed;top:.6rem;right:.8rem;z-index:999;padding:.4rem .7rem;border:1px solid #92a99d;border-radius:.5rem;background:#fff;color:#173c36;font:14px Arial,sans-serif;cursor:pointer';
    link.addEventListener('click', async () => {
      const {error} = await socket.auth.signOut({scope: 'local'});
      if (error) { notice('Could not sign out. Try again.'); return; }
      location.assign('index.html');
    });
    document.body.append(link);
  }

  async function guard(profiles) {
    if (!online) return;
    try {
      const who = await ready;
      if (!profiles.includes(who)) {
        const pick = profiles.length === 1 ? '?profile=' + profiles[0] : '';
        location.replace('index.html' + pick);
        return;
      }
      signOutButton();
    } catch {
      notice('Could not confirm sign-in. Reload to try again.');
    }
  }

  async function chooser() {
    if (!online) return;
    const dialog = document.getElementById('lms-login');
    const form = dialog.querySelector('form');
    const message = dialog.querySelector('[role="status"]');
    let selected;
    function pick(profile, destination) {
      selected = {profile, destination};
      dialog.querySelector('h2').textContent = 'Sign in as ' + names[profile];
      message.textContent = '';
      form.reset();
      if (!dialog.open) dialog.showModal();
    }
    const startRole = new URLSearchParams(location.search).get('profile');
    for (const link of document.querySelectorAll('[data-lms-profile]')) {
      link.addEventListener('click', async event => {
        event.preventDefault();
        const profile = link.dataset.lmsProfile;
        if (await ready.catch(() => null) === profile) location.assign(link.href);
        else pick(profile, link.href);
      });
    }
    if (validRoles.includes(startRole)) pick(startRole, routes[startRole]);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      try {
        await ready;
        const email = form.elements.email.value.trim();
        const password = form.elements.password.value;
        const {data, error} = await socket.auth.signInWithPassword({email, password});
        if (error) throw error;
        const access = await socket.from('family_lms_access').select('profile').eq('user_id', data.user.id).maybeSingle();
        if (access.error || access.data?.profile !== selected.profile) {
          await socket.auth.signOut({scope: 'local'});
          message.textContent = 'This account does not have access to ' + names[selected.profile] + '.';
          return;
        }
        location.assign(selected.destination);
      } catch {
        message.textContent = 'Sign-in failed. Check the email, password and connection.';
      } finally {
        submit.disabled = false;
      }
    });
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    if (await ready.catch(() => null)) signOutButton();
  }

  window.lmsProgress = {online, ready, record, load, guard, chooser};
  // Route-level handling owns sign-in and service errors.
  ready.catch(() => {});
})();
