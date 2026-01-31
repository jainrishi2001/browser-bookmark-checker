import { checkBookmark } from '../utils/checker.js';

/**
 * Background Service Worker (Manifest V3)
 * 
 * Handles bookmark extraction, checking, and communication with popup.
 */

/**
 * Recursively traverse the bookmark tree and extract all bookmarks with URLs
 * @param {chrome.bookmarks.BookmarkTreeNode[]} nodes - Array of bookmark tree nodes
 * @returns {Array<{id: string, title: string, url: string}>} - Flat array of bookmarks
 */
function extractBookmarks(nodes) {
  const bookmarks = [];
  
  for (const node of nodes) {
    // If the node has a URL, it's a bookmark (not a folder)
    if (node.url) {
      bookmarks.push({
        id: node.id,
        title: node.title,
        url: node.url
      });
    }
    
    // If the node has children, recursively traverse them
    if (node.children) {
      const childBookmarks = extractBookmarks(node.children);
      bookmarks.push(...childBookmarks);
    }
  }
  
  return bookmarks;
}

/**
 * Get all bookmarks from Chrome
 * @returns {Promise<Array<{id: string, title: string, url: string}>>}
 */
async function getAllBookmarks() {
  return new Promise((resolve, reject) => {
    chrome.bookmarks.getTree((tree) => {
      if (chrome.runtime.lastError) {
        reject(chrome.runtime.lastError);
        return;
      }
      
      const bookmarks = extractBookmarks(tree);
      resolve(bookmarks);
    });
  });
}

/**
 * Scan and check all bookmarks, sending progress updates to popup
 * This is the main workflow triggered by the popup's "Check Bookmarks" button
 */
async function scanAndCheckBookmarks() {
  try {
    // Step 1: Fetch all bookmarks
    const bookmarks = await getAllBookmarks();
    const totalBookmarks = bookmarks.length;
    
    console.log(`🔍 Starting check of ${totalBookmarks} bookmarks...`);

    // Step 2: Loop through each bookmark and check its status
    for (let i = 0; i < bookmarks.length; i++) {
      const bookmark = bookmarks[i];
      
      try {
        // Check the bookmark URL (get status: working/dead/redirected/paywalled)
        const result = await checkBookmark(bookmark.url);
        
        // Prepare the bookmark result object with all details
        const bookmarkResult = {
          id: bookmark.id,
          title: bookmark.title,
          url: bookmark.url,
          status: result.status,
          httpStatus: result.httpStatus,
          finalUrl: result.finalUrl
        };

        // Send individual result to popup (type: 'result')
        chrome.runtime.sendMessage({
          type: 'result',
          bookmark: bookmarkResult
        });

        // Send progress update to popup (type: 'progress')
        chrome.runtime.sendMessage({
          type: 'progress',
          current: i + 1,
          total: totalBookmarks
        });

        // Save result to chrome.storage.local for persistence
        const storageData = {
          [bookmark.id]: {
            title: bookmark.title,
            url: bookmark.url,
            status: result.status,
            httpStatus: result.httpStatus,
            finalUrl: result.finalUrl,
            checkedAt: new Date().toISOString()
          }
        };
        chrome.storage.local.set(storageData);

        console.log(`✅ [${i + 1}/${totalBookmarks}] ${bookmark.title} → ${result.status}`);
        
      } catch (err) {
        console.error(`❌ Error checking ${bookmark.url}:`, err);
        
        // Even on error, send a result (mark as dead) and update progress
        chrome.runtime.sendMessage({
          type: 'result',
          bookmark: {
            id: bookmark.id,
            title: bookmark.title,
            url: bookmark.url,
            status: 'dead',
            httpStatus: null,
            finalUrl: bookmark.url
          }
        });

        chrome.runtime.sendMessage({
          type: 'progress',
          current: i + 1,
          total: totalBookmarks
        });
      }
    }

    // Step 3: Send completion message to popup
    chrome.runtime.sendMessage({
      type: 'complete'
    });

    console.log('✅ Bookmark check complete!');
    
  } catch (err) {
    console.error('❌ Error during bookmark scanning:', err);
    
    // Send completion message even on error
    chrome.runtime.sendMessage({
      type: 'complete'
    });
  }
}

/**
 * Message listener - handles messages from popup
 * Listens for 'startCheck' action to begin bookmark scanning
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('Received message:', message);
  
  // Handle 'startCheck' action from popup
  if (message.action === 'startCheck') {
    console.log('Starting bookmark check...');
    
    // Start the scan and check workflow
    scanAndCheckBookmarks();
    
    // Send acknowledgment back to popup
    sendResponse({ success: true });
  }
  
  // Return true to indicate we'll send a response asynchronously
  return true;
});

/**
 * Extension installation/update handler
 * Logs bookmark count for debugging
 */
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('Extension installed/updated:', details.reason);
  
  try {
    const bookmarks = await getAllBookmarks();
    console.log(`✓ Total bookmarks found: ${bookmarks.length}`);
    
    if (bookmarks.length > 0 && bookmarks.length <= 5) {
      console.log('\nBookmarks:');
      bookmarks.forEach((bookmark, index) => {
        console.log(`${index + 1}. ${bookmark.title} - ${bookmark.url}`);
      });
    } else if (bookmarks.length > 5) {
      console.log('\nFirst 5 bookmarks:');
      bookmarks.slice(0, 5).forEach((bookmark, index) => {
        console.log(`${index + 1}. ${bookmark.title} - ${bookmark.url}`);
      });
    }
  } catch (error) {
    console.error('Error fetching bookmarks:', error);
  }
});