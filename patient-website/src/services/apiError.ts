import axios from "axios";

type ApiErrorPayload={message?:unknown;code?:unknown;retry_after_seconds?:unknown};

export function apiErrorMessage(error:unknown,fallback:string){
  if(axios.isAxiosError<ApiErrorPayload>(error)){
    const message=error.response?.data?.message;
    if(typeof message==="string"&&message.trim())return message;
  }
  return fallback;
}

export function apiErrorStatus(error:unknown){
  return axios.isAxiosError(error)?error.response?.status:undefined;
}

export function apiErrorCode(error:unknown){
  if(!axios.isAxiosError<ApiErrorPayload>(error))return undefined;
  const code=error.response?.data?.code;
  return typeof code==="string"?code:undefined;
}

export function apiErrorRetryAfter(error:unknown){
  if(!axios.isAxiosError<ApiErrorPayload>(error))return 0;
  const seconds=error.response?.data?.retry_after_seconds;
  return typeof seconds==="number"&&Number.isFinite(seconds)?Math.max(0,Math.ceil(seconds)):0;
}
