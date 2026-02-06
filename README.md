# Auto Refresh Tab - Chrome Extension

[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Chrome Web Store](https://img.shields.io/badge/Chrome-Extension-brightgreen.svg)](https://chrome.google.com/webstore)

A powerful Chrome extension that automatically refreshes tabs to prevent login token expiration and keeps important websites always open.

[中文文档](README_zh.md) | [English Documentation](README.md)

## 🌟 Features

### Multi-Tab Auto Refresh
- **Automatic Refresh**: Keep your login sessions alive by automatically refreshing tabs
- **Custom Intervals**: Set refresh intervals from 10 seconds to 1 hour
- **Individual Control**: Start/stop refresh for specific tabs
- **Real-time Status**: Monitor refresh count and next refresh time

### URL Monitoring & Auto-Open
- **Persistent Monitoring**: Keep important websites always open
- **Background Polling**: Checks every 30 seconds (customizable) if monitored URLs are open
- **Auto Creation**: Automatically opens new tabs for missing URLs
- **Smart Matching**: Handles URL normalization and variations

### Unified Interface
- **Modern UI**: Clean, consistent button styling
- **Real-time Updates**: Live status information
- **Easy Management**: Simple controls for all features

## 🚀 Installation

### From Chrome Web Store (Recommended)
1. Visit the Chrome Web Store
2. Search for "Auto Refresh Tab"
3. Click "Add to Chrome"
4. Confirm installation

### Manual Installation
1. Download or clone this repository
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode" in the top right corner
4. Click "Load unpacked" and select the extension folder
5. The extension icon will appear in your Chrome toolbar

## 📖 Usage Guide

### Basic Auto Refresh
1. Click the extension icon in the Chrome toolbar
2. Set your desired refresh interval (default: 300 seconds)
3. Click "Start Current Tab" to begin auto-refreshing the active tab
4. Use "Stop Current" to pause refreshing for the current tab
5. Use "Stop All Refresh" to stop all refreshing processes

### URL Monitoring
1. In the extension popup, find the "URL Monitoring" section
2. Enter URLs you want to keep open (one per line)
3. Click "Add to Monitor" to add them to the monitoring list
4. Set your preferred check interval (5-300 seconds)
5. The extension will automatically:
   - Check if monitored URLs are open
   - Open new tabs for missing URLs
   - Start auto-refreshing new tabs (300s interval)

### Managing Monitored URLs
- **Remove Individual**: Click the "Remove" button next to any URL
- **Clear All**: Use the "Clear All" button to remove all monitored URLs
- **Adjust Interval**: Change the monitoring frequency as needed

## ⚙️ Configuration Options

### Refresh Settings
- **Interval Range**: 10-3600 seconds
- **Default Interval**: 300 seconds (5 minutes)
- **Per-tab Customization**: Each tab can have its own refresh interval

### Monitoring Settings
- **Check Interval**: 5-300 seconds (default: 30 seconds)
- **URL Validation**: Automatic URL format checking
- **Persistence**: Monitoring list saved between browser sessions

## 🔧 Technical Details

### Permissions Required
- `tabs`: Access to browser tabs for refreshing and monitoring
- `activeTab`: Interaction with the currently active tab
- `storage`: Save settings and monitoring lists

### Architecture
- **Background Service Worker**: Handles periodic tasks and state management
- **Content Script**: Provides page-level functionality
- **Popup UI**: User interface for configuration and control
- **Storage API**: Persistent data storage

### Security
- Complies with Chrome's Content Security Policy
- No external network requests
- All data stored locally

## 📋 Keyboard Shortcuts

Currently, the extension relies on UI interactions. Future versions may include keyboard shortcuts.

## 🐛 Troubleshooting

### Common Issues

**Extension not working:**
- Ensure the extension is enabled in `chrome://extensions/`
- Try reloading the extension
- Check that you have granted necessary permissions

**URLs not opening automatically:**
- Verify URLs are properly formatted (include http:// or https://)
- Check that monitoring is enabled
- Confirm the check interval is set appropriately

**Refresh not starting:**
- Make sure you've set a valid interval (10-3600 seconds)
- Check that the tab is still open
- Try stopping and restarting the refresh

### Getting Help
If you encounter issues not covered here, please:
1. Check the browser console for error messages
2. Verify your Chrome version is up to date
3. Try reinstalling the extension

## 🔄 Changelog

### v1.0.0
- Initial release
- Multi-tab auto-refresh functionality
- URL monitoring and auto-open feature
- Unified button styling
- CSP-compliant event handling

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## 🙏 Acknowledgments

- Inspired by the need to keep important web applications active
- Built with modern Chrome Extension Manifest V3
- Uses efficient background service workers for optimal performance

---

**Note**: This extension is designed for legitimate use cases such as keeping business applications active during work hours. Please use responsibly and in accordance with website terms of service.