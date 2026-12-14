/**
 * MapsLead Finder — Background Service Worker (Manifest V3)
 * Mengaktifkan pembukaan Side Panel saat ikon ekstensi diklik dan
 * memastikan komunikasi runtime berjalan mulus tanpa error yang tidak tertangani.
 */

function configureSidePanel(): void {
  if (chrome.sidePanel && typeof chrome.sidePanel.setPanelBehavior === "function") {
    chrome.sidePanel
      .setPanelBehavior({ openPanelOnActionClick: true })
      .catch((err: unknown) => {
        console.warn("[MapsLead Finder] Gagal mengatur sidePanel behavior:", err);
      });
  }
}

// Konfigurasi saat service worker pertama kali aktif maupun saat ekstensi dipasang/diperbarui
configureSidePanel();

chrome.runtime.onInstalled.addListener(() => {
  configureSidePanel();
});

chrome.runtime.onStartup.addListener(() => {
  configureSidePanel();
});
