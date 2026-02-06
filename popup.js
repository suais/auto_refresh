document.addEventListener('DOMContentLoaded', () => {
  const startBtn = document.getElementById('startBtn');
  const stopCurrentBtn = document.getElementById('stopCurrentBtn');
  const stopAllBtn = document.getElementById('stopAllBtn');
  const intervalInput = document.getElementById('interval');
  const activeTabsList = document.getElementById('activeTabsList');
  const allTabsList = document.getElementById('allTabsList');
  const monitorUrlsTextarea = document.getElementById('monitorUrls');
  const addMonitorBtn = document.getElementById('addMonitorBtn');
  const clearMonitorBtn = document.getElementById('clearMonitorBtn');
  const setIntervalBtn = document.getElementById('setIntervalBtn');
  const monitorIntervalInput = document.getElementById('monitorInterval');
  const monitorStatus = document.getElementById('monitorStatus');
  const monitoredUrlsList = document.getElementById('monitoredUrlsList');
  
  let currentStatus = {};
  let allTabsInfo = [];

  // Request initial status from background script
  chrome.runtime.sendMessage({action: 'getStatus'}, (response) => {
    if (chrome.runtime.lastError) {
      console.error('Error getting status:', chrome.runtime.lastError);
      return;
    }
    if (response) {
      updateUI(response);
    }
  });

  // Get list of all tabs
  chrome.runtime.sendMessage({action: 'getTabList'}, (response) => {
    if (chrome.runtime.lastError) {
      console.error('Error getting tab list:', chrome.runtime.lastError);
      return;
    }
    if (response && response.tabs) {
      allTabsInfo = response.tabs;
      renderAllTabs();
    }
  });
  
  // Get monitored URLs
  chrome.runtime.sendMessage({action: 'getMonitoredUrls'}, (response) => {
    if (chrome.runtime.lastError) {
      console.error('Error getting monitored URLs:', chrome.runtime.lastError);
      return;
    }
    if (response && response.monitoredUrls) {
      renderMonitoredUrls(response.monitoredUrls);
    }
  });

  // Listen for status updates from background script
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'updateStatus') {
      updateUI(request.status);
    }
  });
  
  // Event delegation for dynamically created buttons
  document.addEventListener('click', (event) => {
    const target = event.target;
    
    // Handle tab control buttons
    if (target.matches('[data-action="start"]')) {
      const tabId = parseInt(target.dataset.tabId);
      if (tabId) startTab(tabId);
    }
    
    // Handle stop tab buttons
    if (target.matches('[data-action="stop"]')) {
      const tabId = parseInt(target.dataset.tabId);
      if (tabId) stopTab(tabId);
    }
    
    // Handle remove monitored URL buttons
    if (target.matches('[data-action="remove-monitor"]')) {
      const url = target.dataset.url;
      if (url) removeMonitoredUrl(url);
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
              <button class="btn-danger btn-small" data-tab-id="${tabData.tabId}" data-action="stop">Stop</button>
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
                `<button class="btn-danger btn-small" data-tab-id="${tab.id}" data-action="stop">Stop</button>` :
                `<button class="btn-primary btn-small" data-tab-id="${tab.id}" data-action="start">Start</button>`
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
      if (chrome.runtime.lastError) {
        console.error('Error starting refresh:', chrome.runtime.lastError);
        alert('Failed to start refresh: ' + chrome.runtime.lastError.message);
        return;
      }
      if (response && response.success) {
        // Refresh data
        chrome.runtime.sendMessage({action: 'getStatus'}, (statusResp) => {
          if (!chrome.runtime.lastError && statusResp) {
            updateUI(statusResp);
          }
        });
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (!chrome.runtime.lastError && resp && resp.tabs) {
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
        if (chrome.runtime.lastError) {
          console.error('Error stopping refresh:', chrome.runtime.lastError);
          return;
        }
        if (response && response.success) {
          chrome.runtime.sendMessage({action: 'getStatus'}, (statusResp) => {
            if (!chrome.runtime.lastError && statusResp) {
              updateUI(statusResp);
            }
          });
          chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
            if (!chrome.runtime.lastError && resp && resp.tabs) {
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
      if (chrome.runtime.lastError) {
        console.error('Error stopping all refresh:', chrome.runtime.lastError);
        alert('Failed to stop all refresh: ' + chrome.runtime.lastError.message);
        return;
      }
      if (response && response.success) {
        chrome.runtime.sendMessage({action: 'getStatus'}, (statusResp) => {
          if (!chrome.runtime.lastError && statusResp) {
            updateUI(statusResp);
          }
        });
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (!chrome.runtime.lastError && resp && resp.tabs) {
            allTabsInfo = resp.tabs;
            renderAllTabs();
          }
        });
        // Also update monitored URLs display
        chrome.runtime.sendMessage({action: 'getMonitoredUrls'}, (monitorResp) => {
          if (!chrome.runtime.lastError && monitorResp && monitorResp.monitoredUrls) {
            renderMonitoredUrls(monitorResp.monitoredUrls);
          }
        });
      } else {
        alert('Failed to stop all refresh processes.');
      }
    });
  });

  // Tab control functions
  function startTab(tabId) {
    const interval = parseInt(intervalInput.value) || 300;
    chrome.runtime.sendMessage({
      action: 'startRefresh',
      tabId: tabId,
      interval: interval
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error starting tab refresh:', chrome.runtime.lastError);
        return;
      }
      if (response && response.success) {
        chrome.runtime.sendMessage({action: 'getStatus'}, (statusResp) => {
          if (!chrome.runtime.lastError && statusResp) {
            updateUI(statusResp);
          }
        });
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (!chrome.runtime.lastError && resp && resp.tabs) {
            allTabsInfo = resp.tabs;
            renderAllTabs();
          }
        });
      }
    });
  }

  function stopTab(tabId) {
    chrome.runtime.sendMessage({action: 'stopRefresh', tabId: tabId}, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error stopping tab refresh:', chrome.runtime.lastError);
        return;
      }
      if (response && response.success) {
        chrome.runtime.sendMessage({action: 'getStatus'}, (statusResp) => {
          if (!chrome.runtime.lastError && statusResp) {
            updateUI(statusResp);
          }
        });
        chrome.runtime.sendMessage({action: 'getTabList'}, (resp) => {
          if (!chrome.runtime.lastError && resp && resp.tabs) {
            allTabsInfo = resp.tabs;
            renderAllTabs();
          }
        });
      }
    });
  }
  
  // Add URLs to monitoring
  addMonitorBtn.addEventListener('click', () => {
    const urlsText = monitorUrlsTextarea.value.trim();
    if (!urlsText) {
      showMonitorStatus('Please enter at least one URL.', 'error');
      return;
    }
    
    const urls = urlsText.split('\n')
      .map(url => url.trim())
      .filter(url => url.length > 0)
      .map(url => {
        // Ensure URLs have proper protocol
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
          return 'https://' + url;
        }
        return url;
      });
    
    if (urls.length === 0) {
      showMonitorStatus('No valid URLs found.', 'error');
      return;
    }
    
    addMonitorBtn.disabled = true;
    addMonitorBtn.textContent = 'Adding...';
    
    chrome.runtime.sendMessage({
      action: 'addMonitoredUrls',
      urls: urls
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error adding monitored URLs:', chrome.runtime.lastError);
        showMonitorStatus(`Error: ${chrome.runtime.lastError.message}`, 'error');
        addMonitorBtn.disabled = false;
        addMonitorBtn.textContent = 'Add to Monitor';
        return;
      }
      
      if (response && response.success) {
        showMonitorStatus(`Added ${urls.length} URL(s) to monitoring.`, 'success');
        monitorUrlsTextarea.value = '';
        renderMonitoredUrls(response.monitoredUrls);
      } else {
        showMonitorStatus('Failed to add URLs to monitoring.', 'error');
      }
      
      addMonitorBtn.disabled = false;
      addMonitorBtn.textContent = 'Add to Monitor';
    });
  });
  
  // Clear all monitored URLs
  clearMonitorBtn.addEventListener('click', () => {
    if (confirm('Are you sure you want to clear all monitored URLs?')) {
      chrome.runtime.sendMessage({
        action: 'getMonitoredUrls'
      }, (response) => {
        if (response && response.monitoredUrls) {
          // Remove all URLs one by one
          response.monitoredUrls.forEach(url => {
            chrome.runtime.sendMessage({
              action: 'removeMonitoredUrl',
              url: url
            });
          });
          
          showMonitorStatus('All monitored URLs cleared.', 'success');
          renderMonitoredUrls([]);
        }
      });
    }
  });
  
  // Set monitoring interval
  setIntervalBtn.addEventListener('click', () => {
    const intervalSeconds = parseInt(monitorIntervalInput.value);
    if (isNaN(intervalSeconds) || intervalSeconds < 5 || intervalSeconds > 300) {
      showMonitorStatus('Please enter a valid interval between 5 and 300 seconds.', 'error');
      return;
    }
    
    const intervalMs = intervalSeconds * 1000;
    
    chrome.runtime.sendMessage({
      action: 'setMonitorInterval',
      interval: intervalMs
    }, (response) => {
      if (chrome.runtime.lastError) {
        console.error('Error setting monitor interval:', chrome.runtime.lastError);
        showMonitorStatus(`Error: ${chrome.runtime.lastError.message}`, 'error');
        return;
      }
      
      if (response && response.success) {
        showMonitorStatus(`Monitoring interval set to ${intervalSeconds} seconds.`, 'success');
      } else {
        showMonitorStatus(response.error || 'Failed to set monitoring interval.', 'error');
      }
    });
  });
  
  // Remove individual monitored URL
  function removeMonitoredUrl(url) {
    chrome.runtime.sendMessage({
      action: 'removeMonitoredUrl',
      url: url
    }, (response) => {
      if (response && response.success) {
        renderMonitoredUrls(response.monitoredUrls);
        showMonitorStatus(`Removed ${url} from monitoring.`, 'success');
      }
    });
  }
  
  // Show status message for monitoring
  function showMonitorStatus(message, type) {
    const color = type === 'error' ? '#f44336' : type === 'success' ? '#4CAF50' : '#2196F3';
    monitorStatus.innerHTML = `<span style="color: ${color};">${message}</span>`;
    
    // Clear message after 3 seconds
    setTimeout(() => {
      monitorStatus.innerHTML = '';
    }, 3000);
  }
  
  // Render monitored URLs list
  function renderMonitoredUrls(urls) {
    if (!urls || urls.length === 0) {
      monitoredUrlsList.innerHTML = '<div class="tab-item not-refreshing">No URLs being monitored</div>';
      return;
    }
    
    monitoredUrlsList.innerHTML = urls.map(url => `
      <div class="tab-item refreshing" style="display: flex; justify-content: space-between; align-items: center;">
        <div style="flex: 1; overflow: hidden; text-overflow: ellipsis;">
          <div class="tab-url">${truncateText(url, 60)}</div>
        </div>
        <button class="btn-danger btn-small" data-url="${url}" data-action="remove-monitor">Remove</button>
      </div>
    `).join('');
  }
});