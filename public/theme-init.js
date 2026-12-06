(function () {
  try {
    var saved = localStorage.getItem('qubnexa_theme') || localStorage.getItem('smarttools_theme');
    if (saved === 'dark') {
      document.documentElement.classList.add('dark');
      document.documentElement.style.colorScheme = 'dark';
    }
  } catch {
    // Ignore storage access restrictions
  }
})();
