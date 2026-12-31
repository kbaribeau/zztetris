/* The bag stream and practice controls stay on the page. */
importScripts('st-rules.js', 'pc-coach.js');
self.onmessage = ({ data }) => {
  const { id, state, progress } = data;
  try {
    self.postMessage({ id, advice: PCCoach.decide(state, progress) });
  } catch {
    self.postMessage({ id, advice: { kind: 'abstain', reason: 'error' } });
  }
};
