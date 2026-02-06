// Content script for Auto Refresh Tab extension
// This script runs in the context of web pages and can interact with the DOM

// Check if Chrome extension APIs are available
if (typeof chrome !== 'undefined' && chrome.runtime) {
  console.log('Auto Refresh Tab content script loaded');

  // Listen for messages from the background script
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'getPageInfo') {
      // Return information about the current page
      sendResponse({
        url: window.location.href,
        title: document.title,
        hostname: window.location.hostname
      });
    } else if (request.action === 'showRefreshIndicator') {
      injectRefreshIndicator();
    }
    
    // Handle other potential messages here
    return true; // Required for async sendResponse
  });
} else {
  console.log('Chrome extension APIs not available in this context');
}

// Optional: Inject a small indicator on the page when auto-refresh is active
function injectRefreshIndicator() {
  // Check if indicator already exists
  if (document.getElementById('auto-refresh-indicator')) {
    return;
  }
  
  const indicator = document.createElement('div');
  indicator.id = 'auto-refresh-indicator';
  indicator.textContent = 'Auto Refresh Active';
  indicator.style.position = 'fixed';
  indicator.style.bottom = '10px';
  indicator.style.right = '10px';
  indicator.style.backgroundColor = '#4CAF50';
  indicator.style.color = 'white';
  indicator.style.padding = '5px 10px';
  indicator.style.borderRadius = '4px';
  indicator.style.fontSize = '12px';
  indicator.style.zIndex = '10000';
  indicator.style.opacity = '0.7';
  
  document.body.appendChild(indicator);
  
  // Remove the indicator after 5 seconds
  setTimeout(() => {
    const el = document.getElementById('auto-refresh-indicator');
    if (el) {
      el.remove();
    }
  }, 5000);
}

