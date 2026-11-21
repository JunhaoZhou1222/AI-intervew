/* PDF extraction uses HTTP. All AI providers share the Gradio queue client. */
(function () {
  'use strict';
  let clientPromise;

  function getClient() {
    if (!clientPromise) {
      clientPromise = import('./gradio-client.mjs')
        .then(({Client}) => Client.connect(window.location.origin))
        .catch(error => { clientPromise = undefined; throw error; });
    }
    return clientPromise;
  }

  async function http(path, options = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60000);
    try {
      const response = await fetch(path, {...options, signal: controller.signal});
      const body = await response.json();
      if (!response.ok) throw new Error(typeof body.detail === 'string' ? body.detail : 'The service could not complete your request. Please try again.');
      return body;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The request timed out. Please try again.');
      if (error instanceof TypeError) throw new Error('Could not reach the interview service. Check your internet connection.');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async function predict(endpoint, payload) {
    let response;
    try {
      const client = await getClient();
      response = await client.predict(endpoint, [payload]);
    } catch (error) {
      const message = error?.message || String(error || '');
      if (/(gpu|zerogpu).*quota|quota.*(gpu|zerogpu)|exceeded.*gpu/i.test(message)) {
        throw new Error('There is not enough GPU time left on Hugging Face. Sign in on the Space page to check your quota, or try the demo.');
      }
      throw new Error(message || 'The AI service could not complete your request. Please try again later.');
    }
    const result = response?.data?.[0];
    if (!result || typeof result !== 'object') throw new Error('Could not read the model’s response. Please try again.');
    if (result.detail) throw new Error(result.detail);
    return result;
  }

  window.PracticeAPI = {
    config: async () => {
      const config = await http('/api/config');
      if (config.aiAvailable) getClient().catch(() => {});
      return config;
    },
    uploadCV: file => http('/api/cv', {
      method: 'POST', body: file,
      headers: {'Content-Type': 'application/pdf', 'X-Filename': encodeURIComponent(file.name)}
    }),
    questions: payload => predict('/questions', payload),
    followUp: payload => predict('/follow_up', payload),
    feedback: payload => predict('/feedback', payload),
    coach: payload => predict('/coach', payload)
  };
})();
