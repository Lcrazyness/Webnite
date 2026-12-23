// The one copy of your profile. Changing it saves it and tells every open page.
import { readProfile, writeProfile } from './settings.js';

const listeners = new Set();
export const store = {
  profile: readProfile(),
  set(profile) { if (profile === this.profile) return; this.profile = profile; writeProfile(profile); for (const f of listeners) f(profile); },
  on(f) { listeners.add(f); return () => listeners.delete(f); },
};
