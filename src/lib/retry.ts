import { delay } from '@/lib/utils';

export interface RetryOptions {
  maxAttempts?: number;
  baseDelay?: number; // Base delay in milliseconds
  maxDelay?: number; // Maximum delay in milliseconds
  backoffMultiplier?: number;
  shouldRetry?: (error: any) => boolean;
}

export async function withRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelay = 1000,
    maxDelay = 30000,
    backoffMultiplier = 2,
    shouldRetry = (error) => true
  } = options;

  let lastError: any;
  
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      
      // Don't retry on the last attempt
      if (attempt === maxAttempts) {
        throw error;
      }
      
      // Check if we should retry this error
      if (!shouldRetry(error)) {
        throw error;
      }
      
      // Calculate delay with exponential backoff
      const delayTime = Math.min(
        baseDelay * Math.pow(backoffMultiplier, attempt - 1),
        maxDelay
      );
      
      // Add jitter to prevent thundering herd
      const jitter = delayTime * 0.1 * Math.random();
      const finalDelay = delayTime + jitter;
      
      console.warn(`Operation failed (attempt ${attempt}/${maxAttempts}), retrying in ${Math.round(finalDelay)}ms:`, (error as any)?.message || String(error));
      
      await delay(finalDelay);
    }
  }
  
  throw lastError;
}

// Specific retry functions for common operations
export const emailRetryOptions: RetryOptions = {
  maxAttempts: 3,
  baseDelay: 2000,
  maxDelay: 10000,
  shouldRetry: (error) => {
    // Retry on network errors and rate limits
    if (error?.code === 'ECONNRESET' || 
        error?.code === 'ETIMEDOUT' ||
        error?.message?.includes('rate limit') ||
        error?.message?.includes('timeout')) {
      return true;
    }
    
    // Don't retry on authentication errors
    if (error?.message?.includes('invalid_grant') ||
        error?.message?.includes('authentication failed') ||
        error?.status === 401 ||
        error?.status === 403) {
      return false;
    }
    
    // Retry on 5xx server errors
    if (error?.status >= 500) {
      return true;
    }
    
    return false;
  }
};

export const oauthRetryOptions: RetryOptions = {
  maxAttempts: 2,
  baseDelay: 1000,
  maxDelay: 5000,
  shouldRetry: (error) => {
    // Don't retry on invalid_grant (requires user re-auth)
    if (error?.message?.includes('invalid_grant') || 
        error?.error === 'invalid_grant') {
      return false;
    }
    return true;
  }
};