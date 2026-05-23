// Facebook SDK for JavaScript loader + typed helpers.
// App ID is public (client-side OAuth dialog), safe to ship in code.
export const FB_APP_ID = "4414728042119922";
export const FB_API_VERSION = "v21.0";

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

let loadPromise: Promise<any> | null = null;

export function loadFacebookSdk(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  if (window.FB) return Promise.resolve(window.FB);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise((resolve) => {
    window.fbAsyncInit = function () {
      window.FB!.init({
        appId: FB_APP_ID,
        cookie: true,
        xfbml: true,
        version: FB_API_VERSION,
      });
      window.FB!.AppEvents?.logPageView?.();
      resolve(window.FB);
    };

    (function (d, s, id) {
      const fjs = d.getElementsByTagName(s)[0];
      if (d.getElementById(id)) return;
      const js = d.createElement(s) as HTMLScriptElement;
      js.id = id;
      js.src = "https://connect.facebook.net/en_US/sdk.js";
      js.async = true;
      js.defer = true;
      js.crossOrigin = "anonymous";
      fjs.parentNode!.insertBefore(js, fjs);
    })(document, "script", "facebook-jssdk");
  });

  return loadPromise;
}

export interface FbLoginResponse {
  status: "connected" | "not_authorized" | "unknown";
  authResponse?: {
    accessToken: string;
    userID: string;
    expiresIn: number;
    signedRequest: string;
    graphDomain?: string;
    data_access_expiration_time?: number;
  };
}

export async function fbLogin(scope = "public_profile,email"): Promise<FbLoginResponse> {
  const FB = await loadFacebookSdk();
  return new Promise((resolve) => {
    FB.login((response: FbLoginResponse) => resolve(response), { scope });
  });
}

export async function fbLogout(): Promise<void> {
  const FB = await loadFacebookSdk();
  return new Promise((resolve) => FB.logout(() => resolve()));
}

export async function fbGetLoginStatus(): Promise<FbLoginResponse> {
  const FB = await loadFacebookSdk();
  return new Promise((resolve) => FB.getLoginStatus((r: FbLoginResponse) => resolve(r)));
}
