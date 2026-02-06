// Global variables to track refresh state for multiple tabs
let refreshIntervals = {}; // Object to store intervals for each tab
let refreshCounts = {}; // Object to store refresh counts for each tab
let isRefreshingTabs = {}; // Object to track which tabs are refreshing
let remainingTimes = {}; // Object to track remaining times for each tab
let tabIntervals = {}; // Object to store interval settings for each tab
let activeTabs = []; // Array to track active tab IDs

// Format time in MM:SS format
function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'startRefresh') {
    startRefresh(request.tabId, request.interval);
    sendResponse({success: true});
  } else if (request.action === 'stopRefresh') {
    stopRefresh(request.tabId);
    sendResponse({success: true});
  } else if (request.action === 'stopAllRefresh') {
    stopAllRefresh();
    sendResponse({success: true});
  } else if (request.action === 'getStatus') {
    sendResponse(getAllStatus());
  } else if (request.action === 'getTabList') {
    getActiveTabsInfo().then(tabsInfo => {
      sendResponse({tabs: tabsInfo});
    });
    return true; // Required for async response
  }
  
  return true; // Required for async sendResponse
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

// Function to update popup if it's open
function updatePopup() {
  chrome.runtime.sendMessage({
    action: 'updateStatus',
    status: getAllStatus()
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
    activeTabs: activeTabs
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
    'activeTabs'
  ]);
  
  // Restore state objects
  refreshIntervals = result.refreshIntervals || {};
  refreshCounts = result.refreshCounts || {};
  isRefreshingTabs = result.isRefreshingTabs || {};
  remainingTimes = result.remainingTimes || {};
  tabIntervals = result.tabIntervals || {};
  activeTabs = result.activeTabs || [];
  
  // Restart any active refresh processes
  activeTabs.forEach(tabId => {
    if (isRefreshingTabs[tabId]) {
      const interval = tabIntervals[tabId] || 300;
      remainingTimes[tabId] = remainingTimes[tabId] || interval;
      // Restart the refresh process for this tab
      startRefresh(tabId, interval);
    }
  });
}

// Initialize the extension
restoreState();

// Listen for extension installation/update
chrome.runtime.onInstalled.addListener(() => {
  restoreState();
});