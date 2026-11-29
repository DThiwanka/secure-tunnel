import { describe, it, expect, vi } from 'vitest';
import { createTunnel, applyAxiosInterceptor } from '../packages/client/src';
import React from 'react';
import { TunnelContext, useTunnel } from '../packages/client/src/react-context';

describe('Axios Adapter', () => {
  const secretKey = 'my-super-secret-key-32-chars-long-123456';
  const signatureKey = 'sig-key-12345';

  it('should intercept outgoing Axios requests and unwrap responses', async () => {
    const client = createTunnel({
      endpoint: '/api/gateway',
      secretKey,
      signatureKey,
      encryption: true,
      signing: true,
      compression: true,
    });

    const mockAxiosInstance = {
      interceptors: {
        request: {
          use: vi.fn(),
        },
        response: {
          use: vi.fn(),
        },
      },
    };

    applyAxiosInterceptor(mockAxiosInstance, client);

    expect(mockAxiosInstance.interceptors.request.use).toHaveBeenCalled();
    expect(mockAxiosInstance.interceptors.response.use).toHaveBeenCalled();

    // Verify request interceptor logic directly
    const requestHandler = mockAxiosInstance.interceptors.request.use.mock.calls[0][0];
    const dummyConfig = {
      method: 'get',
      url: '/products',
      headers: {},
      params: { category: 'electronics' },
    };

    const interceptRes = await requestHandler(dummyConfig);
    expect(interceptRes.url).toBe('/api/gateway');
    expect(interceptRes.method).toBe('post');
    expect(interceptRes.tunnelProcessed).toBe(true);
    expect(interceptRes.data).toBeDefined(); // Contains TunnelEnvelope

    // Verify response interceptor logic directly
    const responseHandler = mockAxiosInstance.interceptors.response.use.mock.calls[0][0];
    const mockEnvelope = await client.prepareEnvelope('GET', '/products');
    const mockAxiosResponse = {
      config: interceptRes,
      data: mockEnvelope.envelope,
    };

    // We make sure the payload is decrypted back to products JSON
    const unwrapped = await responseHandler(mockAxiosResponse);
    expect(unwrapped.data).toBeDefined();
    expect(unwrapped.data.url).toBe('/products');
  });
});

describe('React Context', () => {
  it('should propagate client context to useTunnel hook', () => {
    const client = createTunnel({
      endpoint: '/api/gateway',
    });

    // Mock React.useContext to return our client
    const spy = vi.spyOn(React, 'useContext').mockReturnValue(client);

    const result = useTunnel();
    expect(result).toBe(client);
    expect(spy).toHaveBeenCalledWith(TunnelContext);

    spy.mockRestore();
  });

  it('should throw if hook is used outside provider', () => {
    // Mock React.useContext to return null (no provider)
    const spy = vi.spyOn(React, 'useContext').mockReturnValue(null);

    expect(() => {
      useTunnel();
    }).toThrow('useTunnel must be used within a TunnelProvider');

    spy.mockRestore();
  });
});