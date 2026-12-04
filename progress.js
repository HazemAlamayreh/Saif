(() => {
  'use strict';
  const config = window.lmsProgressConfig;
  const online = Boolean(config?.url && config?.publishableKey);
  const localKey = profile => 'amyreh-progress-v1-' + profile + '-';
  const names = {saif: 'Saif', sanad: 'Sanad', parent: 'Parent'};
  const routes = {saif: 'saif.html', sanad: 'sanad.html', parent: 'parent.html'};
  const validRoles = Object.keys(routes);
  const isLearner = profile => profile === 'saif' || profile === 'sanad';
  const progressRoute = profile => 'parent.html?learner=' + profile;

  function sessionDestination(who, profile, destination) {
    if (who === profile) return destination;
    if (isLearner(who) && isLearner(profile)) return progressRoute(profile);
    return null;
  }
  let session = null;
  let role = null;
  let socket;
  let authStorage;
  let authStorageKey;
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
    authStorageKey = 'sb-' + new URL(config.url).hostname.split('.')[0] + '-auth-token';
    authStorage = sessionStorage.getItem(authStorageKey) ? sessionStorage : localStorage;
    socket = createClient(config.url, config.publishableKey, {auth: {
      storageKey: authStorageKey,
      storage: {
        getItem: key => authStorage.getItem(key),
        setItem: (key, value) => authStorage.setItem(key, value),
        removeItem: key => authStorage.removeItem(key)
      }
    }});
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

  async function record(profile, kind, subject, activity, results, completed = true, totalQuestions = null) {
    const answerItems = Array.isArray(results)
      ? results.filter(item => item && typeof item === 'object' && item.question)
      : [];
    const graded = answerItems.filter(item => typeof item.correct === 'boolean');
    const firstTry = answerItems.filter(item =>
      typeof item.firstAttemptCorrect === 'boolean' || typeof item.correct === 'boolean'
    );
    const firstTryCorrect = firstTry.filter(item =>
      typeof item.firstAttemptCorrect === 'boolean' ? item.firstAttemptCorrect : item.correct
    ).length;
    const answeredCount = answerItems.filter(item =>
      item.response !== undefined && item.response !== null && String(item.response).trim() !== ''
    ).length;
    const summary = {
      __lmsSummary: true,
      questionCount: totalQuestions !== null && totalQuestions !== undefined && Number.isFinite(Number(totalQuestions)) ? Number(totalQuestions) : answerItems.length,
      answeredCount,
      correctCount: graded.filter(item => item.correct === true).length,
      wrongCount: graded.filter(item => item.correct === false).length,
      gradedCount: graded.length,
      firstTryCorrectCount: firstTryCorrect,
      firstTryEvaluatedCount: firstTry.length,
      firstTryWrongCount: firstTry.length - firstTryCorrect,
      firstTryPercent: firstTry.length ? Math.round(firstTryCorrect / firstTry.length * 100) : null
    };
    const row = {
      id: crypto.randomUUID(), learner: profile, kind, subject, activity,
      answers: [...answerItems, summary], completed, happened_at: new Date().toISOString()
    };
    try {
      const who = await ready;
      if (online && who !== profile) {
        notice('Sign in as the learner to sync this activity.');
        return;
      }
      const key = localKey(profile);
      localStorage.setItem(key + row.id, JSON.stringify(row));
      if (online) localStorage.setItem(pendingKey() + row.id, JSON.stringify(row));
      window.dispatchEvent(new Event('lmsprogress'));
      if (online) flush();
    } catch {
      notice('Progress could not be saved. Check your connection and browser storage.');
    }
  }

  async function load(profile) {
    if (!online) return read(localKey(profile));
    if (!validRoles.includes(await ready)) throw new Error('Sign in to view progress.');
    const all = [];
    for (let start = 0; ; start += 500) {
      const {data, error} = await socket.from('family_lms_progress').select('*')
        .eq('learner', profile).order('happened_at').order('id').range(start, start + 499);
      if (error) throw error;
      all.push(...data);
      if (data.length < 500) {
        const merged = new Map();
        for (const row of [...all, ...read(localKey(profile))]) merged.set(row.id, row);
        return [...merged.values()].sort((a,b) =>
          String(a.happened_at || '').localeCompare(String(b.happened_at || ''))
        );
      }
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
    for (const home of document.querySelectorAll('a[href="index.html"]')) {
      home.href = 'index.html?choose=1';
    }
  }

  async function guard(profiles) {
    if (!online) return;
    try {
      const who = await ready;
      if (!profiles.includes(who)) {
        const pick = profiles.length === 1 ? '?profile=' + profiles[0] : '';
        location.replace(profiles.length === 1 && isLearner(who) && isLearner(profiles[0])
          ? progressRoute(profiles[0]) : 'index.html' + pick);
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
      form.elements.remember.checked = profile !== 'parent';
      if (!dialog.open) dialog.showModal();
    }
    const params = new URLSearchParams(location.search);
    const startRole = params.get('profile');
    const currentRole = await ready.catch(() => null);
    const resume = startRole
      ? sessionDestination(currentRole, startRole, routes[startRole])
      : !params.has('choose') && validRoles.includes(currentRole) ? routes[currentRole] : null;
    if (resume) {
      location.replace(resume);
      return;
    }
    for (const link of document.querySelectorAll('[data-lms-profile]')) {
      link.addEventListener('click', async event => {
        event.preventDefault();
        const profile = link.dataset.lmsProfile;
        const destination = sessionDestination(currentRole, profile, link.href);
        if (destination) location.assign(destination);
        else pick(profile, link.href);
      });
    }
    if (validRoles.includes(startRole)) pick(startRole, routes[startRole]);
    form.addEventListener('submit', async event => {
      event.preventDefault();
      const submit = form.querySelector('[type="submit"]');
      submit.disabled = true;
      const previousStorage = authStorage;
      const target = selected;
      try {
        await ready;
        const email = form.elements.email.value.trim();
        const password = form.elements.password.value;
        authStorage = form.elements.remember.checked ? localStorage : sessionStorage;
        const {data, error} = await socket.auth.signInWithPassword({email, password});
        form.elements.password.value = '';
        if (error) throw error;
        const access = await socket.from('family_lms_access').select('profile').eq('user_id', data.user.id).maybeSingle();
        if (access.error) throw access.error;
        const accountRole = access.data?.profile;
        const destination = sessionDestination(accountRole, target.profile, target.destination);
        if (!destination) {
          await socket.auth.signOut({scope: 'local'});
          message.textContent = accountRole
            ? 'Choose the profile that matches this account.'
            : 'Sign-in succeeded. Ask Parent to link this account to a profile.';
          authStorage = previousStorage;
          return;
        }
        if (authStorage !== previousStorage) previousStorage.removeItem(authStorageKey);
        location.assign(destination);
      } catch {
        authStorage = previousStorage;
        message.textContent = 'Sign-in failed. Check the email, password and connection.';
      } finally {
        submit.disabled = false;
      }
    });
    dialog.querySelector('[data-close]').addEventListener('click', () => dialog.close());
    if (currentRole) signOutButton();
  }

  window.lmsProgress = {online, ready, record, load, guard, chooser};
  // Route-level handling owns sign-in and service errors.
  ready.catch(() => {});
})();
