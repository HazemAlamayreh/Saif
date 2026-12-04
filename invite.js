'use strict';

const invitation = new URLSearchParams(location.hash.slice(1));
const token = invitation.get('i');
const profile = invitation.get('profile');
const form = document.querySelector('form');
const status = document.querySelector('[role="status"]');
const button = form.querySelector('button');
const names = {saif: 'Saif', sanad: 'Sanad', parent: 'Parent'};
const project = window.lmsProgressConfig?.url;

if (!project) {
  status.textContent = 'Account setup is not available yet.';
} else if (!Object.hasOwn(names, profile) || !/^[a-f0-9]{64}$/.test(token ?? '')) {
  status.textContent = 'Open the full invitation link that Parent shared with you.';
} else {
  document.querySelector('h1').textContent = 'Create your ' + names[profile] + ' account';
  form.hidden = false;
  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    status.textContent = 'Creating your account…';
    try {
      const response = await fetch(project + '/functions/v1/family-signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: window.lmsProgressConfig.publishableKey,
          Authorization: 'Bearer ' + window.lmsProgressConfig.gatewayAnonKey
        },
        body: JSON.stringify({
          email: form.elements.email.value.trim(),
          password: form.elements.password.value,
          token
        })
      });
      const result = await response.json();
      if (!response.ok) {
        status.textContent = result.message || 'Account setup is temporarily unavailable.';
        return;
      }
      form.reset();
      location.replace('index.html?profile=' + profile);
    } catch {
      status.textContent = 'Account setup is temporarily unavailable. Try again.';
    } finally {
      button.disabled = false;
    }
  });
}
