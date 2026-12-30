/* The bag stream and practice controls stay on the page. */
importScripts('st-rules.js', 'lst-coach.js');
self.onmessage = ({ data }) => {
  const { id, state, progress } = data;
  try {
    self.postMessage({ id, advice: LstCoach.decide(state, progress) });
  } catch {
    self.postMessage({ id, advice: { kind: 'abstain', reason: 'error' } });
  }
};
