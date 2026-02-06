// Global variables to track refresh state for multiple tabs
let refreshIntervals = {}; // Object to store intervals for each tab
let refreshCounts = {}; // Object to store refresh counts for each tab
let isRefreshingTabs = {}; // Object to track which tabs are refreshing
let remainingTimes = {}; // Object to track remaining times for each tab
let tabIntervals = {}; // Object to store interval settings for each tab
let activeTabs = []; // Array to track active tab IDs
let lastPopupUpdate = 0; // Timestamp of last popup update
let popupUpdateDelay = 1000; // Minimum delay between popup updates (ms)

// Variables for URL monitoring
let monitoredUrls = []; // Array of URLs to monitor
let urlMonitorInterval = null; // Interval for URL monitoring
let monitorCheckInterval = 30000; // Check every 30 seconds (30000ms)

// Format time in MM:SS format
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  // Handle synchronous responses
  if (request.action === 'startRefresh') {
    startRefresh(request.tabId, request.interval);
    sendResponse({success: true});
    return false; // Synchronous response
  } else if (request.action === 'stopRefresh') {
    stopRefresh(request.tabId);
    sendResponse({success: true});
    return false; // Synchronous response
  } else if (request.action === 'stopAllRefresh') {
    stopAllRefresh();
    sendResponse({success: true});
    return false; // Synchronous response
  } else if (request.action === 'getStatus') {
    sendResponse(getAllStatus());
    return false; // Synchronous response
  } else if (request.action === 'getTabList') {
    // Handle asynchronous response
    getActiveTabsInfo().then(tabsInfo => {
      sendResponse({tabs: tabsInfo});
    }).catch(error => {
      console.error('Error getting tab list:', error);
      sendResponse({tabs: []});
    });
    return true; // Asynchronous response
  } else if (request.action === 'addMonitoredUrls') {
    // Add URLs to monitoring list
    addMonitoredUrls(request.urls);
    sendResponse({success: true, monitoredUrls: monitoredUrls});
    return false; // Synchronous response
  } else if (request.action === 'removeMonitoredUrl') {
    // Remove URL from monitoring list
    removeMonitoredUrl(request.url);
    sendResponse({success: true, monitoredUrls: monitoredUrls});
    return false; // Synchronous response
  } else if (request.action === 'getMonitoredUrls') {
    // Get current monitored URLs
    sendResponse({monitoredUrls: monitoredUrls});
    return false; // Synchronous response
  } else if (request.action === 'setMonitorInterval') {
    // Set monitoring interval
    if (request.interval && request.interval >= 5000) {
      monitorCheckInterval = request.interval;
      restartUrlMonitoring();
      sendResponse({success: true, interval: monitorCheckInterval});
    } else {
      sendResponse({success: false, error: 'Interval must be at least 5000ms'});
    }
    return false; // Synchronous response
  }
  
  // For unknown actions, send a default response
  sendResponse({success: false, error: 'Unknown action'});
  return false;
});

// Function to start the refresh process for a specific tab
function startRefresh(tabId, interval) {
  // Clear any existing interval for this tab
  if (refreshIntervals[tabId]) {
    clearInterval(refreshIntervals[tabId]);
  }
  
  // Initialize tab data if not exists
  if (!refreshCounts[tabId]) refreshCounts[tabId] = 0;
  if (!remainingTimes[tabId]) remainingTimes[tabId] = interval;
  
  tabIntervals[tabId] = interval;
  isRefreshingTabs[tabId] = true;
  remainingTimes[tabId] = interval;
  
  // Add to active tabs list if not already there
  if (!activeTabs.includes(tabId)) {
    activeTabs.push(tabId);
  }
  
  // Immediately refresh the tab
  chrome.tabs.reload(tabId);
  refreshCounts[tabId]++;
  
  // Set up the interval for future refreshes
  refreshIntervals[tabId] = setInterval(() => {
    chrome.tabs.reload(tabId);
    refreshCounts[tabId]++;
    remainingTimes[tabId] = interval;
    
    // Update popup if it's open
    updatePopup();
  }, interval * 1000); // Convert to milliseconds
  
  // Set up countdown timer for this tab
  const countdownInterval = setInterval(() => {
    if (!isRefreshingTabs[tabId]) {
      clearInterval(countdownInterval);
      return;
    }
    
    remainingTimes[tabId]--;
    
    if (remainingTimes[tabId] <= 0) {
      remainingTimes[tabId] = interval;
    }
    
    // Update popup if it's open
    updatePopup();
  }, 1000);
  
  // Save state to storage
  saveState();
}

// Function to stop the refresh process for a specific tab
function stopRefresh(tabId) {
  if (refreshIntervals[tabId]) {
    clearInterval(refreshIntervals[tabId]);
    delete refreshIntervals[tabId];
  }
  
  isRefreshingTabs[tabId] = false;
  remainingTimes[tabId] = 0;
  
  // Remove from active tabs list
  const index = activeTabs.indexOf(tabId);
  if (index > -1) {
    activeTabs.splice(index, 1);
  }
  
  // Update popup if it's open
  updatePopup();
  
  // Save state to storage
  saveState();
}

// Function to stop all refresh processes
function stopAllRefresh() {
  activeTabs.forEach(tabId => {
    stopRefresh(tabId);
  });
  
  // Clear all data
  refreshIntervals = {};
  refreshCounts = {};
  isRefreshingTabs = {};
  remainingTimes = {};
  tabIntervals = {};
  activeTabs = [];
  
  // Also clear URL monitoring list
  monitoredUrls = [];
  stopUrlMonitoring();
  
  // Update popup if it's open
  updatePopup();
  
  // Save state to storage
  saveState();
}

// Function to get status for all tabs
function getAllStatus() {
  return {
    tabs: activeTabs.map(tabId => ({
      tabId: tabId,
      isRefreshing: isRefreshingTabs[tabId] || false,
      refreshCount: refreshCounts[tabId] || 0,
      remainingTime: remainingTimes[tabId] || 0,
      interval: tabIntervals[tabId] || 300
    }))
  };
}

// Function to get information about active tabs
async function getActiveTabsInfo() {
  const tabs = await chrome.tabs.query({});
  return tabs.map(tab => ({
    id: tab.id,
    title: tab.title,
    url: tab.url,
    isRefreshing: isRefreshingTabs[tab.id] || false,
    refreshCount: refreshCounts[tab.id] || 0
  }));
}

// Function to update popup if it's open (with rate limiting)
function updatePopup() {
  const now = Date.now();
  // Only send update if enough time has passed since last update
  if (now - lastPopupUpdate < popupUpdateDelay) {
    return;
  }
  lastPopupUpdate = now;
  
  chrome.runtime.sendMessage({
    action: 'updateStatus',
    status: getAllStatus()
  }, (response) => {
    // Handle potential errors silently since popup might not be open
    if (chrome.runtime.lastError) {
      // Popup is not open or not listening, this is normal
      // console.debug('Popup not available for update:', chrome.runtime.lastError.message);
      return;
    }
  });
}

// Function to save state to storage
async function saveState() {
  await chrome.storage.local.set({
    refreshIntervals: refreshIntervals,
    refreshCounts: refreshCounts,
    isRefreshingTabs: isRefreshingTabs,
    remainingTimes: remainingTimes,
    tabIntervals: tabIntervals,
    activeTabs: activeTabs,
    monitoredUrls: monitoredUrls,
    monitorCheckInterval: monitorCheckInterval
  });
}

// Function to restore state from storage
async function restoreState() {
  const result = await chrome.storage.local.get([
    'refreshIntervals',
    'refreshCounts', 
    'isRefreshingTabs',
    'remainingTimes',
    'tabIntervals',
    'activeTabs',
    'monitoredUrls',
    'monitorCheckInterval'
  ]);
  
  // Restore state objects
  refreshIntervals = result.refreshIntervals || {};
  refreshCounts = result.refreshCounts || {};
  isRefreshingTabs = result.isRefreshingTabs || {};
  remainingTimes = result.remainingTimes || {};
  tabIntervals = result.tabIntervals || {};
  activeTabs = result.activeTabs || [];
  monitoredUrls = result.monitoredUrls || [];
  monitorCheckInterval = result.monitorCheckInterval || 30000;
  
  // Restart any active refresh processes
  activeTabs.forEach(tabId => {
    if (isRefreshingTabs[tabId]) {
      const interval = tabIntervals[tabId] || 300;
      remainingTimes[tabId] = remainingTimes[tabId] || interval;
      // Restart the refresh process for this tab
      startRefresh(tabId, interval);
    }
  });
  
  // Start URL monitoring if there are monitored URLs
  if (monitoredUrls.length > 0) {
    startUrlMonitoring();
  }
}

// Initialize the extension
restoreState();

// Function to add URLs to monitoring list
function addMonitoredUrls(urls) {
  const newlyAddedUrls = [];
  
  urls.forEach(url => {
    // Validate URL
    try {
      new URL(url);
      // Add if not already in the list
      if (!monitoredUrls.includes(url)) {
        monitoredUrls.push(url);
        newlyAddedUrls.push(url);
      }
    } catch (e) {
      console.warn('Invalid URL skipped:', url);
    }
  });
  
  // Save to storage
  saveState();
  
  // Start/restart monitoring
  startUrlMonitoring();
  
  // Automatically start refreshing for newly added URLs (300s default)
  if (newlyAddedUrls.length > 0) {
    setTimeout(async () => {
      const allTabs = await chrome.tabs.query({});
      newlyAddedUrls.forEach(url => {
        const tab = allTabs.find(t => normalizeUrlForComparison(t.url) === normalizeUrlForComparison(url));
        if (tab) {
          startRefresh(tab.id, 300); // 300 seconds default
        }
      });
    }, 1000); // Wait 1 second for tabs to be created
  }
}

// Function to remove URL from monitoring list
function removeMonitoredUrl(url) {
  const index = monitoredUrls.indexOf(url);
  if (index > -1) {
    monitoredUrls.splice(index, 1);
    saveState();
  }
  
  // If no URLs left, stop monitoring
  if (monitoredUrls.length === 0) {
    stopUrlMonitoring();
  }
}

// Function to start URL monitoring
function startUrlMonitoring() {
  if (urlMonitorInterval || monitoredUrls.length === 0) {
    return;
  }
  
  console.log('Starting URL monitoring for:', monitoredUrls);
  
  // Run initial check
  checkMonitoredUrls();
  
  // Set up periodic checking
  urlMonitorInterval = setInterval(() => {
    checkMonitoredUrls();
  }, monitorCheckInterval);
}

// Function to stop URL monitoring
function stopUrlMonitoring() {
  if (urlMonitorInterval) {
    clearInterval(urlMonitorInterval);
    urlMonitorInterval = null;
    console.log('Stopped URL monitoring');
  }
}

// Function to restart URL monitoring (when interval changes)
function restartUrlMonitoring() {
  if (monitoredUrls.length > 0) {
    stopUrlMonitoring();
    startUrlMonitoring();
  }
}

// Function to check monitored URLs and open missing ones
async function checkMonitoredUrls() {
  if (monitoredUrls.length === 0) return;
  
  try {
    // Get all current tabs
    const allTabs = await chrome.tabs.query({});
    const openUrls = allTabs.map(tab => tab.url);
    
    // Check each monitored URL
    for (const url of monitoredUrls) {
      const isOpen = openUrls.some(openUrl => 
        normalizeUrlForComparison(openUrl) === normalizeUrlForComparison(url)
      );
      
      if (!isOpen) {
        console.log('Opening monitored URL:', url);
        await chrome.tabs.create({url: url});
      }
    }
  } catch (error) {
    console.error('Error checking monitored URLs:', error);
  }
}

// Helper function to normalize URLs for comparison
function normalizeUrlForComparison(url) {
  try {
    const urlObj = new URL(url);
    // Remove trailing slash for consistent comparison
    let pathname = urlObj.pathname;
    if (pathname.endsWith('/') && pathname.length > 1) {
      pathname = pathname.slice(0, -1);
    }
    return `${urlObj.origin}${pathname}${urlObj.search}`;
  } catch (e) {
    return url;
  }
}

// Listen for extension installation/update
chrome.runtime.onInstalled.addListener(() => {
  restoreState();
});