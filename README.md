# Auto Refresh Tab Chrome Extension

## Overview
This Chrome extension allows you to automatically refresh a specific tab at regular intervals to prevent login token expiration.

## Features
- Specify any tab for automatic refreshing
- Manually set refresh intervals (10 seconds to 1 hour)
- Runs in the background even when popup is closed
- Tracks the number of refreshes
- Start and stop functionality
- Countdown timer showing time until next refresh

## Installation
1. Open Chrome and navigate to `chrome://extensions/`
2. Enable "Developer mode" in the top-right corner
3. Click "Load unpacked" and select this folder
4. The extension should now appear in your toolbar

## Usage
1. Navigate to the tab you want to refresh
2. Click the extension icon
3. Set your desired refresh interval in seconds
4. Click "Start Refresh"
5. The tab will now refresh automatically at the specified interval
6. Use "Stop Refresh" to halt the process

## Icons
The manifest references icon files (icon16.png, icon48.png, icon128.png) which you need to add to the extension directory. These should be PNG files with the respective dimensions.

## Technical Details
- Uses Manifest V3
- Background service worker handles the refresh intervals
- Popup interface for controlling the refresh process
- State is preserved between sessions using Chrome's storage API