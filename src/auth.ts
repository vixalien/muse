import CONSTANTS from "./constants-ng.json" with { type: "json" };
import { RequestClient } from "./request.ts";
import { wait } from "./util.ts";
import { Store } from "./store.ts";
import { ERROR_CODE, MuseError } from "./errors.ts";

interface TokenResponseFromLoginCode {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  scope: string;
}

type TokenResponseFromRefreshToken = Omit<
  TokenResponseFromLoginCode,
  "refresh_token"
>;

export interface Token {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_date: Date;
  expires_in: number;
}

export interface LoginCode {
  device_code: string;
  user_code: string;
  expires_in: number;
  interval: number;
  verification_url: string;
}

export interface PureAuthenticatorOptions {
  token?: Token;
}

interface AuthenticatorOptions extends PureAuthenticatorOptions {
  client: RequestClient;
  store: Store;
}

export type RequiresLoginEvent = CustomEvent<
  (_fn: () => Promise<void>) => void
>;

interface AuthenticatorEventMap {
  "requires-login": RequiresLoginEvent;
  "token-changed": Event;
}

export interface Authenticator extends EventTarget {
  addEventListener<K extends keyof AuthenticatorEventMap>(
    type: K,
    listener: (this: Authenticator, ev: AuthenticatorEventMap[K]) => any,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener<K extends keyof AuthenticatorEventMap>(
    type: K,
    listener: (this: Authenticator, ev: AuthenticatorEventMap[K]) => any,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
}

/**
 * Authenticates with youtube's API
 */
export class Authenticator extends EventTarget {
  _token: Token | null = null;
  store: Store;
  client: RequestClient;

  constructor(options: AuthenticatorOptions) {
    super();
    this.token = options.token ?? options.store.get("token") ?? null;
    this.store = options.store;
    this.client = options.client;
  }

  set token(token: Token | null) {
    if (token) token.expires_date = new Date(token.expires_date);
    this._token = token;
    this.store?.set("token", token);
    this.dispatchEvent(new Event("token-changed"));
  }

  get token() {
    return this._token;
  }

  /**
   * Get if the API requires a login
   */
  async requires_login() {
    if (!this.has_token()) {
      let fn: () => Promise<void> = () => Promise.resolve();
      this.dispatchEvent(
        new CustomEvent("requires-login", {
          detail: (_fn) => {
            fn = _fn;
          },
        }) satisfies RequiresLoginEvent,
      );

      await fn();
    }
    return !this.has_token();
  }

  has_token() {
    return this.token != null;
  }

  /**
   * Get a login code to login via Google Authentiction
   */
  async get_login_code() {
    const response = await this.client.request(
      "https://www.youtube.com/o/oauth2/device/code",
      {
        method: "post",
        data: {
          client_id: CONSTANTS.CLIENT_ID,
          scope: CONSTANTS.SCOPE,
        },
      },
    );

    if (!response.ok) {
      const text = await response.text();
      throw new MuseError(
        ERROR_CODE.AUTH_CANT_GET_LOGIN_CODE,
        "Can't get login code",
        { cause: text },
      );
    }

    const data = await response.json() as LoginCode;

    return data;
  }

  /**
   * After getting a login code, get a token
   */
  async load_token_with_code(
    login_code: LoginCode,
    signal?: AbortSignal,
  ): Promise<Token>;

  /**
   * @deprecated Pass the login code directly
   */
  async load_token_with_code(
    code: string,
    interval?: number,
    signal?: AbortSignal,
  ): Promise<Token>;

  async load_token_with_code(...args: any[]): Promise<Token> {
    let res: TokenResponseFromLoginCode | null = null;
    let tries = 0;

    let code: string, interval: number, signal: AbortSignal | undefined;

    if (typeof args[0] === "string") {
      [code, interval = 5, signal] = args;
    } else {
      [{ device_code: code, interval }, signal] = args;
    }

    while (!res || !res.refresh_token) {
      signal?.throwIfAborted();

      const response = await this.client.request(
        "https://oauth2.googleapis.com/token",
        {
          method: "post",
          data: {
            client_id: CONSTANTS.CLIENT_ID,
            client_secret: CONSTANTS.CLIENT_SECRET,
            code: code,
            grant_type: "http://oauth.net/grant_type/device/1.0",
          },
          signal,
        },
      );

      res = await response.json() as TokenResponseFromLoginCode;

      if (!response.ok) await wait(interval * 1000);

      tries++;
    }

    return this.token = {
      ...res,
      expires_date: new Date(Date.now() + res.expires_in * 1000),
    };
  }

  /**
   * Smartly load a token, when you have already loaded one
   * If a token is present, it will check if it is expired
   */
  async get_token() {
    const token = this.token;

    if (!token) {
      throw new MuseError(
        ERROR_CODE.AUTH_NO_TOKEN,
        "No token present, use `get_login_code` to get a new token",
      );
    }

    if (token.expires_date < new Date()) {
      const res = await this.client.request(
        "https://oauth2.googleapis.com/token",
        {
          method: "post",
          data: {
            client_id: CONSTANTS.CLIENT_ID,
            client_secret: CONSTANTS.CLIENT_SECRET,
            grant_type: "refresh_token",
            refresh_token: token.refresh_token,
          },
        },
      );

      if (!res.ok) {
        // throw the error, but also set the token to null
        this.token = null;
        const text = await res.text();
        throw new MuseError(
          ERROR_CODE.AUTH_INVALID_REFRESH_TOKEN,
          `Can't refresh token, refresh token is invalid or expired`,
          { cause: text },
        );
      }

      const new_token = await res.json() as TokenResponseFromRefreshToken;

      this.token = {
        ...token,
        ...new_token,
        expires_date: new Date(Date.now() + new_token.expires_in * 1000),
      };

      return this.token;
    }

    return token;
  }

  async get_headers(): Promise<{ Authorization?: string }> {
    if (this.has_token()) {
      const token = await this.get_token();

      return {
        Authorization: `${token.token_type} ${token.access_token}`,
      };
    } else {
      return {};
    }
  }
}
