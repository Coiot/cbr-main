export function normalizeThemeMode(value) {
  return value === 'light' ? 'light' : 'dark';
}

export function applyThemeMode(preference) {
  if (typeof document === 'undefined') return;
  const mode = normalizeThemeMode(preference);
  document.documentElement.setAttribute('data-theme', mode);
  document.documentElement.style.colorScheme = mode;
}

// This runs in the document head before CSS loads, including when storage is blocked.
export const themeHeadScript = `(function(){
  var mode="dark";
  try {
    if(window.localStorage.getItem("themeMode")==="light") mode="light";
  } catch(error){}
  document.documentElement.setAttribute("data-theme",mode);
  document.documentElement.style.colorScheme=mode;
})()`;
