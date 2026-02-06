document.addEventListener('DOMContentLoaded', () => {
  const startBtn = document.getElementById('startBtn');
  const stopCurrentBtn = document.getElementById('stopCurrentBtn');
  const stopAllBtn = document.getElementById('stopAllBtn');
  const intervalInput = document.getElementById('interval');
  const activeTabsList = document.getElementById('activeTabsList');
  const allTabsList = document.getElementById('allTabsList');
  
  let currentStatus = {};
  let allTabsInfo = [];

  // Request initial status from background script
  chrome.runtime.sendMessage({action: 'getStatus'}, (response) => {
    if (response) {
      updateUI(response);
    }
  });

  // Get list of all tabs
  chrome.runtime.sendMessage({action: 'getTabList'}, (response) => {
    if (response && response.tabs) {
      allTabsInfo = response.tabs;
      renderAllTabs();
    }
  });

  // Listen for status updates from background script
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'updateStatus') {
      updateUI(request.status);
    }
  });

  // Format time in MM:SS format
  function formatTime(seconds) {
    if (seconds === null || seconds === undefined || seconds <= 0) {
      return '--:--';
    }
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  // Truncate text for display
  function truncateText(text, maxLength) {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + '...';
  }

  // Update the UI based on the current state
  function updateUI(status) {
    currentStatus = status;
    renderActiveTabs();
    updateCurrentTabButtons();
  }

  // Render active refresh tabs
  function renderActiveTabs() {
    if (!currentStatus.tabs || currentStatus.tabs.length === 0) {
      activeTabsList.innerHTML = '<div class="tab-item not-refreshing">No active refresh tabs</div>';
      return;
    }

    activeTabsList.innerHTML = currentStatus.tabs.map(tabData => {
      const tabInfo = allTabsInfo.find(t => t.id === tabData.tabId);
      const title = tabInfo ? truncateText(tabInfo.title, 50) : 'Unknown Tab';
      const url = tabInfo ? truncateText(tabInfo.url, 60) : '';
      
      return `
        <div class="tab-item refreshing">
          <div class="tab-title">${title}</div>
          ${url ? `<div class="tab-url">${url}</div>` : ''}
          <div class="tab-status">
            <span>Count: ${tabData.refreshCount} | Next: ${formatTime(tabData.remainingTime)}</span>
            <div class="tab-controls">
              <button class="small-btn" style="background-color: #f44336; color: white;" 
                      onclick="stopTab(${tabData.tabId})">Stop</button>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Render all tabs
  function renderAllTabs() {
    if (!allTabsInfo || allTabsInfo.length === 0) {
      allTabsList.innerHTML = '<div class="tab-item not-refreshing">No tabs found</div>';
      return;
    }

    allTabsList.innerHTML = allTabsInfo.map(tab => {
      const isActive = currentStatus.tabs && currentStatus.tabs.some(t => t.tabId === tab.id);
      const title = truncateText(tab.title, 50);
      const url = truncateText(tab.url, 60);
      
      return `
        <div class="tab-item ${isActive ? 'refreshing' : 'not-refreshing'}">
          <div class="tab-title">${title}</div>
          <div class="tab-url">${url}</div>
          <div class="tab-status">
            <span>${isActive ? 'Refreshing' : 'Not Refreshing'}</span>
            <div class="tab-controls">
              ${isActive ? 
                `<button class="small-btn" style="background-color: #f44336; color: white;" 
                        onclick="stopTab(${tab.id})">Stop</button>` :
                `<button class="small-btn" style="background-color: #4CAF50; color: white;" 
                        onclick="startTab(${tab.id})">Start</button>`
              }
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  // Update buttons for current tab
  function updateCurrentTabButtons() {
    chrome.tabs.query({active: true, currentWindow: true}, ([tab]) => {
      if (tab) {
        const isCurrentRefreshing = currentStatus.tabs && 
          currentStatus.tabs.some(t => t.tabId === tab.id && t.isRefreshing);
        
        stopCurrentBtn.disabled = !isCurrentRefreshing;
        stopCurrentBtn.classList.toggle('disabled', !isCurrentRefreshing);
      }
    });
  }

  // Start refresh for current tab
  startBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    
    if (!tab) {
      alert('Could not access the current tab.');
      return;
    }

    const interval = parseInt(intervalInput.value);
    
    if (isNaN(interval) || interval < 10 || interval > 3600) {
      alert('Please enter a valid interval between 10 and 3600 seconds.');
      return;
    }

    chrome.runtime.sendMessage({
      action: 'startRefresh',
      tabId: tab.id,
      interval: interval
    }, (response) => {
      if (response && response.success) {
        // Refresh data
        chrome.runtime.sendMessage({action: 'getStatus'}, updateUI);
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (resp && resp.tabs) {
            allTabsInfo = resp.tabs;
            renderAllTabs();
          }
        });
      } else {
        alert('Failed to start refresh.');
      }
    });
  });

  // Stop current tab refresh
  stopCurrentBtn.addEventListener('click', async () => {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    
    if (tab) {
      chrome.runtime.sendMessage({action: 'stopRefresh', tabId: tab.id}, (response) => {
        if (response && response.success) {
          chrome.runtime.sendMessage({action: 'getStatus'}, updateUI);
          chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
            if (resp && resp.tabs) {
              allTabsInfo = resp.tabs;
              renderAllTabs();
            }
          });
        }
      });
    }
  });

  // Stop all refresh processes
  stopAllBtn.addEventListener('click', () => {
    chrome.runtime.sendMessage({action: 'stopAllRefresh'}, (response) => {
      if (response && response.success) {
        chrome.runtime.sendMessage({action: 'getStatus'}, updateUI);
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (resp && resp.tabs) {
            allTabsInfo = resp.tabs;
            renderAllTabs();
          }
        });
      }
    });
  });

  // Global functions for button clicks
  window.startTab = function(tabId) {
    const interval = parseInt(intervalInput.value) || 300;
    chrome.runtime.sendMessage({
      action: 'startRefresh',
      tabId: tabId,
      interval: interval
    }, (response) => {
      if (response && response.success) {
        chrome.runtime.sendMessage({action: 'getStatus'}, updateUI);
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (resp && resp.tabs) {
            allTabsInfo = resp.tabs;
            renderAllTabs();
          }
        });
      }
    });
  };

  window.stopTab = function(tabId) {
    chrome.runtime.sendMessage({action: 'stopRefresh', tabId: tabId}, (response) => {
      if (response && response.success) {
        chrome.runtime.sendMessage({action: 'getStatus'}, updateUI);
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (resp && resp.tabs) {
            allTabsInfo = resp.tabs;
            renderAllTabs();
          }
        });
      }
    });
  };
});