import { axiosClient } from '../axiosClient';

/** Home page data gathered from every module for the signed-in person (see HomeController). */
export const homeApi = {
  todos: () => axiosClient.get('/api/home/todos').then((res) => res.data),
  today: () => axiosClient.get('/api/home/today').then((res) => res.data),
  setup: () => axiosClient.get('/api/home/setup').then((res) => res.data),
  /** { admin, choice, showWelcome, tourCompleted } for the first-run welcome popup and product tour. */
  onboarding: () => axiosClient.get('/api/home/onboarding', { _silent: true }).then((res) => res.data),
  chooseOnboarding: (choice) => axiosClient.put('/api/home/onboarding/choice', { choice }).then((res) => res.data),
  setTourCompleted: (completed = true) => axiosClient.put('/api/home/onboarding/tour', { completed }).then((res) => res.data),
};

/** Starts the product tour from anywhere (ProductTour listens for this event). */
export function startProductTour() {
  window.dispatchEvent(new CustomEvent('vettri:tour'));
}

/** Opens the Ask Vettri panel from anywhere (the top bar listens for this event). */
export function askVettri(query = '') {
  window.dispatchEvent(new CustomEvent('vettri:ask', { detail: { query } }));
}
