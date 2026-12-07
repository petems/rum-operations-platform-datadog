// Datadog Browser RUM bootstrap.
//
// Deliberately "vanilla": auto-collected views, actions, resources and errors only.
// There are NO startOperation/succeedOperation/failOperation calls anywhere in this app.
// The only frontend hints are `data-dd-action-name` attributes on buttons, which give
// clicks stable names that operation step queries can match (@action.name:pay).
(function (h, o, u, n, d) {
  var cfg = window.RUM_CONFIG || {};
  if (!cfg.applicationId || !cfg.clientToken) {
    console.info("[rum] DD_APPLICATION_ID / DD_CLIENT_TOKEN not configured, skipping RUM init");
    return;
  }
  h = h[d] = h[d] || {
    q: [],
    onReady: function (c) {
      h.q.push(c);
    },
  };
  d = o.createElement(u);
  d.async = 1;
  d.src = n;
  n = o.getElementsByTagName(u)[0];
  n.parentNode.insertBefore(d, n);
})(
  window,
  document,
  "script",
  "https://www.datadoghq-browser-agent.com/" + ((window.RUM_CONFIG || {}).cdnRegion || "us1") + "/v6/datadog-rum.js",
  "DD_RUM",
);

window.DD_RUM &&
  window.DD_RUM.onReady(function () {
    var cfg = window.RUM_CONFIG;
    window.DD_RUM.init({
      applicationId: cfg.applicationId,
      clientToken: cfg.clientToken,
      site: cfg.site,
      service: cfg.service,
      env: cfg.env,
      version: cfg.version,
      sessionSampleRate: 100,
      sessionReplaySampleRate: 100,
      trackUserInteractions: true,
      trackResources: true,
      trackLongTasks: true,
      defaultPrivacyLevel: "mask-user-input",
    });
  });
