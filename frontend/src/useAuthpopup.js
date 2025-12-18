// frontend/src/useAuthPopup.js
import { useCallback, useEffect } from "react";
import { startAuthPopupUrl } from "./api";
 
/**
 * useAuthPopup returns openAuthPopup() that opens the backend oauth URL in a popup
 * and listens for window.postMessage({type:'oauth_success'}) from the backend callback.
 */
export function useAuthPopup(onAuthSuccess) {
  const openAuthPopup = useCallback(() => {
    const url = startAuthPopupUrl();
    // open popup; backend will postMessage parent window when auth complete
    const popup = window.open(url, "oauth", "width=600,height=700");
    // fallback polling could be added if needed
    return popup;
  }, []);
 
  useEffect(() => {
    function listener(e) {
      try {
        if (e && e.data && e.data.type === "oauth_success") {
          if (typeof onAuthSuccess === "function") onAuthSuccess();
        }
      } catch (err) {
        // ignore
      }
    }
    window.addEventListener("message", listener);
    return () => window.removeEventListener("message", listener);
  }, [onAuthSuccess]);
 
  return { openAuthPopup };
}
 