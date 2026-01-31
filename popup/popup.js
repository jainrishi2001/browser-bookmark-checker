/**
 * Popup Script - Bookmark Checker UI Logic
 * 
 * Handles user interactions, communicates with service worker,
 * and updates the UI with real-time progress and results.
 */

// DOM element references
let checkButton;
let progressSection;
let progressText;
let progressFill;
let summarySection;
let filterSection;
let filterToggle;
let filterButtonsContainer;
let filterBadge;
let filterBadgeText;
let filterBadgeClear;
let resultsSection;
let resultsList;
let noResultsMessage;
let filterButtons;

// Counters for summary
let counts = {
  total: 0,
  working: 0,
  dead: 0,
  redirected: 0,
  paywalled: 0
};

// Current active filter
let activeFilter = 'all';

// Filter collapsed state
let isFilterCollapsed = true;

/**
 * Initialize the popup when DOM is loaded
 */
document.addEventListener('DOMContentLoaded', () => {
  // Get references to all UI elements
  checkButton = document.getElementById('checkButton');
  progressSection = document.getElementById('progressSection');
  progressText = document.getElementById('progressText');
  progressFill = document.getElementById('progressFill');
  summarySection = document.getElementById('summarySection');
  filterSection = document.getElementById('filterSection');
  filterToggle = document.getElementById('filterToggle');
  filterButtonsContainer = document.getElementById('filterButtons');
  filterBadge = document.getElementById('filterBadge');
  filterBadgeText = document.getElementById('filterBadgeText');
  filterBadgeClear = document.getElementById('filterBadgeClear');
  resultsSection = document.getElementById('resultsSection');
  resultsList = document.getElementById('resultsList');
  noResultsMessage = document.getElementById('noResultsMessage');
  filterButtons = document.querySelectorAll('.filter-btn');

  // Attach event listener to the "Check Bookmarks" button
  checkButton.addEventListener('click', startBookmarkCheck);

  // Attach event listener to filter toggle button
  filterToggle.addEventListener('click', toggleFilters);

  // Attach event listener to filter badge clear button
  filterBadgeClear.addEventListener('click', clearFilterBadge);

  // Attach event listeners to filter buttons
  filterButtons.forEach(button => {
    button.addEventListener('click', () => {
      const filter = button.getAttribute('data-filter');
      setActiveFilter(filter);
    });
  });

  // Listen for messages from the service worker (progress updates)
  chrome.runtime.onMessage.addListener(handleMessage);
});

/**
 * Start the bookmark checking process
 * Sends a message to the service worker to begin scanning
 */
function startBookmarkCheck() {
  // Disable the button to prevent multiple clicks
  checkButton.disabled = true;
  checkButton.textContent = 'Checking...';

  // Reset counters and UI
  resetUI();

  // Show progress section
  progressSection.style.display = 'block';
  resultsSection.style.display = 'block';

  // Send message to service worker to start checking bookmarks
  chrome.runtime.sendMessage({ action: 'startCheck' }, (response) => {
    if (chrome.runtime.lastError) {
      console.error('Error sending message:', chrome.runtime.lastError);
      checkButton.disabled = false;
      checkButton.textContent = 'Check Bookmarks';
    }
  });
}

/**
 * Handle messages from the service worker
 * @param {Object} message - Message object from service worker
 * @param {Object} sender - Sender information
 * @param {Function} sendResponse - Function to send response back
 */
function handleMessage(message, sender, sendResponse) {
  switch (message.type) {
    case 'progress':
      // Update progress indicator
      updateProgress(message.current, message.total);
      break;

    case 'result':
      // Add a single bookmark result to the list
      addBookmarkResult(message.bookmark);
      break;

    case 'complete':
      // Scan is complete
      onCheckComplete();
      break;

    default:
      console.log('Unknown message type:', message.type);
  }
}

/**
 * Update the progress indicator
 * @param {number} current - Current number of bookmarks checked
 * @param {number} total - Total number of bookmarks
 */
function updateProgress(current, total) {
  // Update progress text
  progressText.textContent = `Checked ${current} of ${total} bookmarks`;

  // Update progress bar width
  const percentage = total > 0 ? (current / total) * 100 : 0;
  progressFill.style.width = `${percentage}%`;
}

/**
 * Add a bookmark result to the results list
 * @param {Object} bookmark - Bookmark object with id, title, url, status, httpStatus, finalUrl
 */
function addBookmarkResult(bookmark) {
  // Update counters
  counts.total++;
  if (bookmark.status === 'working') counts.working++;
  else if (bookmark.status === 'dead') counts.dead++;
  else if (bookmark.status === 'redirected') counts.redirected++;
  else if (bookmark.status === 'paywalled') counts.paywalled++;

  // Create result item element
  const resultItem = document.createElement('div');
  resultItem.className = `result-item status-${bookmark.status}`;

  // Create result header (title + status badge)
  const resultHeader = document.createElement('div');
  resultHeader.className = 'result-header';

  const resultTitle = document.createElement('span');
  resultTitle.className = 'result-title';
  resultTitle.textContent = bookmark.title || 'Untitled';
  resultTitle.title = bookmark.title || 'Untitled'; // Tooltip for long titles

  const resultStatus = document.createElement('span');
  resultStatus.className = 'result-status';
  resultStatus.textContent = bookmark.status;

  resultHeader.appendChild(resultTitle);
  resultHeader.appendChild(resultStatus);

  // Create URL container (URL text + copy icon)
  const urlContainer = document.createElement('div');
  urlContainer.className = 'result-url-container';

  // Create URL element
  const resultUrl = document.createElement('span');
  resultUrl.className = 'result-url';
  resultUrl.textContent = bookmark.url;
  resultUrl.title = bookmark.url; // Tooltip for long URLs

  // Create copy icon button (clipboard icon)
  const copyIcon = document.createElement('button');
  copyIcon.className = 'copy-icon';
  copyIcon.innerHTML = `
    <svg class="clipboard-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path>
      <rect x="8" y="2" width="8" height="4" rx="1" ry="1"></rect>
    </svg>
    <svg class="check-icon" style="display: none;" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="20 6 9 17 4 12"></polyline>
    </svg>
  `;
  copyIcon.title = 'Copy URL to clipboard';
  
  // Add click handler to copy URL
  copyIcon.addEventListener('click', () => {
    copyUrlToClipboard(bookmark.url, copyIcon);
  });

  // Assemble URL container
  urlContainer.appendChild(resultUrl);
  urlContainer.appendChild(copyIcon);

  // Assemble the result item
  resultItem.appendChild(resultHeader);
  resultItem.appendChild(urlContainer);

  // Add to the results list (prepend to show newest first)
  resultsList.insertBefore(resultItem, resultsList.firstChild);

  // Update summary section
  updateSummary();
}

/**
 * Copy URL to clipboard and show visual feedback
 * @param {string} url - The URL to copy
 * @param {HTMLElement} iconButton - The copy icon button element
 */
async function copyUrlToClipboard(url, iconButton) {
  try {
    // Use Clipboard API to copy URL
    await navigator.clipboard.writeText(url);
    
    // Visual feedback: Switch from clipboard icon to check icon
    const clipboardIcon = iconButton.querySelector('.clipboard-icon');
    const checkIcon = iconButton.querySelector('.check-icon');
    
    // Hide clipboard, show checkmark
    clipboardIcon.style.display = 'none';
    checkIcon.style.display = 'block';
    iconButton.classList.add('copied');
    iconButton.title = 'Copied!';
    
    // Revert back to clipboard icon after 2 seconds
    setTimeout(() => {
      clipboardIcon.style.display = 'block';
      checkIcon.style.display = 'none';
      iconButton.classList.remove('copied');
      iconButton.title = 'Copy URL to clipboard';
    }, 2000);
    
  } catch (error) {
    console.error('Failed to copy URL:', error);
    
    // Show error feedback (shake animation via CSS class)
    iconButton.classList.add('copy-error');
    iconButton.title = 'Failed to copy';
    
    setTimeout(() => {
      iconButton.classList.remove('copy-error');
      iconButton.title = 'Copy URL to clipboard';
    }, 2000);
  }
}

/**
 * Toggle the filter buttons visibility (expand/collapse)
 */
function toggleFilters() {
  isFilterCollapsed = !isFilterCollapsed;
  
  if (isFilterCollapsed) {
    // Collapse filters
    filterButtonsContainer.classList.add('collapsed');
  } else {
    // Expand filters
    filterButtonsContainer.classList.remove('collapsed');
  }
  
  // Update badge visibility based on collapsed state
  updateFilterBadge();
}

/**
 * Update the filter badge visibility and text
 * Shows badge when filter is active (not "all") and panel is collapsed
 */
function updateFilterBadge() {
  // Show badge only if:
  // 1. Filter is not "all"
  // 2. Filter panel is collapsed
  if (activeFilter !== 'all' && isFilterCollapsed) {
    // Capitalize first letter of filter name
    const filterName = activeFilter.charAt(0).toUpperCase() + activeFilter.slice(1);
    filterBadgeText.textContent = filterName;
    
    // Remove all status classes
    filterBadge.classList.remove('badge-working', 'badge-dead', 'badge-redirected', 'badge-paywalled');
    
    // Add status-specific class for color
    filterBadge.classList.add(`badge-${activeFilter}`);
    
    filterBadge.style.display = 'flex';
  } else {
    filterBadge.style.display = 'none';
  }
}

/**
 * Clear the filter badge and reset to "all" filter
 * @param {Event} e - Click event
 */
function clearFilterBadge(e) {
  // Prevent the filter toggle from being triggered
  e.stopPropagation();
  
  // Reset filter to "all"
  setActiveFilter('all');
}

/**
 * Set the active filter and apply filtering to results
 * @param {string} filter - The filter to apply ('all', 'working', 'dead', 'redirected', 'paywalled')
 */
function setActiveFilter(filter) {
  activeFilter = filter;
  
  // Update active button state
  filterButtons.forEach(button => {
    if (button.getAttribute('data-filter') === filter) {
      button.classList.add('active');
    } else {
      button.classList.remove('active');
    }
  });
  
  // Update filter badge
  updateFilterBadge();
  
  // Apply filter to results
  applyFilter();
}

/**
 * Apply the current filter to bookmark results
 * Shows/hides result items based on active filter
 * Displays "no results" message if no bookmarks match the filter
 */
function applyFilter() {
  const resultItems = resultsList.querySelectorAll('.result-item');
  let visibleCount = 0;
  
  resultItems.forEach(item => {
    if (activeFilter === 'all') {
      // Show all items
      item.style.display = 'block';
      visibleCount++;
    } else {
      // Show only items matching the filter
      if (item.classList.contains(`status-${activeFilter}`)) {
        item.style.display = 'block';
        visibleCount++;
      } else {
        item.style.display = 'none';
      }
    }
  });
  
  // Show "no results" message if no bookmarks match the filter
  if (visibleCount === 0) {
    noResultsMessage.style.display = 'block';
    resultsList.style.display = 'none';
  } else {
    noResultsMessage.style.display = 'none';
    resultsList.style.display = 'flex';
  }
}

/**
 * Update the summary section with current counts
 */
function updateSummary() {
  document.getElementById('totalCount').textContent = counts.total;
  document.getElementById('workingCount').textContent = counts.working;
  document.getElementById('deadCount').textContent = counts.dead;
  document.getElementById('redirectedCount').textContent = counts.redirected;
  document.getElementById('paywalledCount').textContent = counts.paywalled;

  // Show summary and filter sections if not already visible
  summarySection.style.display = 'block';
  filterSection.style.display = 'block';
}

/**
 * Called when the bookmark check is complete
 */
function onCheckComplete() {
  // Re-enable the button
  checkButton.disabled = false;
  checkButton.textContent = 'Check Bookmarks';

  // Update progress text to show completion
  progressText.textContent = `Completed checking ${counts.total} bookmarks`;
  progressFill.style.width = '100%';

  console.log('Bookmark check complete!', counts);
}

/**
 * Reset the UI and counters
 */
function resetUI() {
  // Reset counters
  counts = {
    total: 0,
    working: 0,
    dead: 0,
    redirected: 0,
    paywalled: 0
  };

  // Clear results list and hide no-results message
  resultsList.innerHTML = '';
  noResultsMessage.style.display = 'none';
  resultsList.style.display = 'flex';

  // Reset progress
  progressText.textContent = 'Checked 0 of 0 bookmarks';
  progressFill.style.width = '0%';

  // Reset filter to 'all' and collapse filters
  activeFilter = 'all';
  isFilterCollapsed = true;
  filterButtons.forEach(button => {
    if (button.getAttribute('data-filter') === 'all') {
      button.classList.add('active');
    } else {
      button.classList.remove('active');
    }
  });
  filterButtonsContainer.classList.add('collapsed');
  filterBadge.style.display = 'none'; // Hide filter badge

  // Hide sections
  progressSection.style.display = 'none';
  summarySection.style.display = 'none';
  filterSection.style.display = 'none';
  resultsSection.style.display = 'none';
}
