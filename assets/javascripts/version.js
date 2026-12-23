// The Upgrade page's version field rewrites the version in every command, so the copy buttons
// copy commands that run as they are. Only the text of code blocks changes; nothing is sent anywhere.
(function () {
  const valid = /^\d+\.\d+\.\d+(-[0-9A-Za-z.]+)?$/;
  function setup() {
    const input = document.getElementById("ck-version");
    if (!input || input.dataset.ready) return;
    input.dataset.ready = "1";
    const from = input.dataset.default;
    // Whole blocks, as plain text: highlighting can split a version such as 0.2.0 into several tokens.
    const blocks = [];
    document.querySelectorAll("pre code").forEach(function (code) {
      if (code.textContent.includes(from)) blocks.push([code, code.textContent]);
    });
    function apply() {
      const v = input.value.trim().replace(/^v/, "");
      const ok = valid.test(v);
      input.classList.toggle("ck-invalid", !ok);
      if (!ok) return;
      blocks.forEach(function (entry) { entry[0].textContent = entry[1].split(from).join(v); });
    }
    input.addEventListener("input", apply);
    apply();
  }
  // With instant navigation, pages load without a full reload: document$ announces each one.
  if (window.document$) window.document$.subscribe(setup);
  else document.addEventListener("DOMContentLoaded", setup);
})();
