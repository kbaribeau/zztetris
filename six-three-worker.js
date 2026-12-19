importScripts('st-rules.js', 'six-three-coach.js');
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, advice: SixThreeCoach.decide(data.state) });
  } catch {
    self.postMessage({
      id: data.id,
      advice: { kind: 'abstain', reason: 'worker-error' },
    });
  }
};
