// Facebook SDK for JavaScript loader + typed helpers.
// App ID is public (client-side OAuth dialog), safe to ship in code.
export const FB_APP_ID = "2797594713950128";
export const FB_API_VERSION = "v21.0";

declare global {
  interface Window {
    FB?: any;
    fbAsyncInit?: () => void;
  }
}

let loadPromise: Promise<any> | null = null;
let initializedAppId: string | null = null;

function initializeFacebookSdk(FB: any, appId: string) {
  FB.init({
    appId,
    cookie: true,
    xfbml: true,
    version: FB_API_VERSION,
  });
  initializedAppId = appId;
  FB.AppEvents?.logPageView?.();
}

export function loadFacebookSdk(appId = FB_APP_ID): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("SSR"));
  if (window.FB) {
    if (initializedAppId !== appId) initializeFacebookSdk(window.FB, appId);
    return Promise.resolve(window.FB);
  }
  if (loadPromise) {
    return loadPromise.then((FB) => {
      if (initializedAppId !== appId) initializeFacebookSdk(FB, appId);
      return FB;
    });
  }

  loadPromise = new Promise((resolve) => {
    window.fbAsyncInit = function () {
      initializeFacebookSdk(window.FB!, appId);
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

export async function fbLogin(scope = "public_profile,email", appId = FB_APP_ID): Promise<FbLoginResponse> {
  const FB = await loadFacebookSdk(appId);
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

type FacebookApiMethod = "get" | "post" | "delete";

export interface FacebookPagePublishInput {
  fbPageId: string;
  message: string;
  imageDataUrl?: string | null;
}

const PAGE_PUBLISH_SCOPE = ["pages_show_list", "pages_read_engagement", "pages_manage_posts"].join(",");

export async function fbApi<T>(path: string, method: FacebookApiMethod, params: Record<string, unknown> = {}): Promise<T> {
  const FB = await loadFacebookSdk();
  return new Promise((resolve, reject) => {
    FB.api(path, method, params, (response: any) => {
      if (!response) {
        reject(new Error("Facebook returned no response"));
        return;
      }
      if (response.error) {
        reject(new Error(response.error.message ?? "Facebook API error"));
        return;
      }
      resolve(response as T);
    });
  });
}

export async function getFacebookPageAccessTokenForPublish(fbPageId: string, appId = FB_APP_ID): Promise<string> {
  const login = await fbLogin(PAGE_PUBLISH_SCOPE, appId);
  const userToken = login.authResponse?.accessToken;
  if (login.status !== "connected" || !userToken) {
    throw new Error("Facebook login was not completed");
  }

  const pages = await fbApi<{ data?: Array<{ id: string; name?: string; access_token?: string }> }>("/me/accounts", "get", {
    fields: "id,name,access_token",
    access_token: userToken,
  });
  const page = pages.data?.find((p) => p.id === fbPageId);
  if (!page?.access_token) {
    throw new Error("Facebook did not return publishing access for the selected Page");
  }
  return page.access_token;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, payload] = dataUrl.split(",");
  if (!header || !payload) throw new Error("Generated image is invalid");
  const mime = header.match(/^data:(.*?);base64$/)?.[1] ?? "image/png";
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

async function resolvePhotoPostId(photoId: string, pageAccessToken: string): Promise<string> {
  const photo = await fbApi<{ post_id?: string }>(`/${photoId}`, "get", {
    fields: "post_id",
    access_token: pageAccessToken,
  });
  if (!photo.post_id) throw new Error("Facebook uploaded the image but did not create a visible Page post");
  return photo.post_id;
}

async function publishPhotoViaBrowserFetch(
  fbPageId: string,
  pageAccessToken: string,
  message: string,
  imageDataUrl: string,
): Promise<string> {
  const fd = new FormData();
  fd.append("caption", message);
  fd.append("published", "true");
  fd.append("access_token", pageAccessToken);
  fd.append("source", dataUrlToBlob(imageDataUrl), "generated-post-image.png");

  const res = await fetch(`https://graph.facebook.com/${FB_API_VERSION}/${fbPageId}/photos`, {
    method: "POST",
    body: fd,
  });
  const json = (await res.json().catch(() => ({}))) as { id?: string; post_id?: string; error?: { message?: string } };
  if (!res.ok || json.error) {
    throw new Error(json.error?.message ?? `Facebook photo publish failed (${res.status})`);
  }
  if (json.post_id) return json.post_id;
  if (json.id) return resolvePhotoPostId(json.id, pageAccessToken);
  throw new Error("Facebook did not return a post ID");
}

export async function publishFacebookPagePostWithSdk(
  input: FacebookPagePublishInput & { pageAccessToken?: string },
): Promise<string> {
  const pageAccessToken = input.pageAccessToken ?? (await getFacebookPageAccessTokenForPublish(input.fbPageId));

  if (input.imageDataUrl) {
    let photo: { id?: string; post_id?: string };
    try {
      photo = await fbApi<{ id?: string; post_id?: string }>(`/${input.fbPageId}/photos`, "post", {
        caption: input.message,
        published: true,
        source: dataUrlToBlob(input.imageDataUrl),
        access_token: pageAccessToken,
      });
    } catch {
      return publishPhotoViaBrowserFetch(input.fbPageId, pageAccessToken, input.message, input.imageDataUrl);
    }
    if (photo.post_id) return photo.post_id;
    if (photo.id) return resolvePhotoPostId(photo.id, pageAccessToken);
    throw new Error("Facebook did not return a post ID");
  }

  const post = await fbApi<{ id?: string }>(`/${input.fbPageId}/feed`, "post", {
    message: input.message,
    access_token: pageAccessToken,
  });
  if (!post.id) throw new Error("Facebook did not return a post ID");
  return post.id;
}
