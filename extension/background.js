const viewerUrl = chrome.runtime.getURL('viewer.html');
const fileRule = {
  id: 1,
  condition: { regexFilter: '^(file://[^?#]*\\.csv)(?:[?#].*)?$', resourceTypes: ['main_frame'] },
  action: { type: 'redirect', redirect: { regexSubstitution: `${viewerUrl}#\\1` } },
};

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: viewerUrl }).catch(console.error);
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [fileRule.id],
    addRules: [fileRule],
  }).catch(console.error);
});
