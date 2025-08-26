// 库存管理系统 Service Worker
const CACHE_NAME = 'inventory-management-v1.0.0';
const STATIC_CACHE_NAME = 'inventory-static-v1.0.0';
const DYNAMIC_CACHE_NAME = 'inventory-dynamic-v1.0.0';

// 需要缓存的静态资源
const STATIC_ASSETS = [
  '/inventory-management-system/',
  '/inventory-management-system/index.html',
  '/inventory-management-system/manifest.json',
  '/inventory-management-system/icon.svg',
  '/inventory-management-system/assets/index.css',
  '/inventory-management-system/assets/index.js'
];

// 动态缓存的资源模式
const DYNAMIC_CACHE_PATTERNS = [
  /\/inventory-management-system\/.*/,
  /\/assets\/.*/
];

// 安装事件 - 缓存静态资源
self.addEventListener('install', event => {
  console.log('[SW] 安装中...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE_NAME)
      .then(cache => {
        console.log('[SW] 缓存静态资源');
        return cache.addAll(STATIC_ASSETS);
      })
      .then(() => {
        console.log('[SW] 静态资源缓存完成');
        return self.skipWaiting();
      })
      .catch(error => {
        console.error('[SW] 缓存静态资源失败:', error);
      })
  );
});

// 激活事件 - 清理旧缓存
self.addEventListener('activate', event => {
  console.log('[SW] 激活中...');
  
  event.waitUntil(
    caches.keys()
      .then(cacheNames => {
        return Promise.all(
          cacheNames.map(cacheName => {
            if (cacheName !== STATIC_CACHE_NAME && 
                cacheName !== DYNAMIC_CACHE_NAME) {
              console.log('[SW] 删除旧缓存:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('[SW] 激活完成');
        return self.clients.claim();
      })
  );
});

// 拦截网络请求
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  
  // 只处理同源请求
  if (url.origin !== location.origin) {
    return;
  }
  
  // 对于导航请求，优先使用网络，失败时使用缓存
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(response => {
          // 成功获取网络响应，更新缓存
          const responseClone = response.clone();
          caches.open(DYNAMIC_CACHE_NAME)
            .then(cache => cache.put(request, responseClone));
          return response;
        })
        .catch(() => {
          // 网络失败，使用缓存
          return caches.match('/inventory-management-system/index.html')
            .then(response => {
              return response || new Response(
                '<!DOCTYPE html><html><head><title>离线模式</title></head><body><h1>应用离线</h1><p>请检查网络连接</p></body></html>',
                { headers: { 'Content-Type': 'text/html' } }
              );
            });
        })
    );
    return;
  }
  
  // 对于其他请求，使用缓存优先策略
  event.respondWith(
    caches.match(request)
      .then(cachedResponse => {
        if (cachedResponse) {
          // 找到缓存，同时在后台更新
          fetch(request)
            .then(response => {
              if (response.ok) {
                const responseClone = response.clone();
                caches.open(DYNAMIC_CACHE_NAME)
                  .then(cache => cache.put(request, responseClone));
              }
            })
            .catch(() => {});
          
          return cachedResponse;
        }
        
        // 没有缓存，尝试网络请求
        return fetch(request)
          .then(response => {
            if (response.ok) {
              // 检查是否应该缓存此资源
              const shouldCache = DYNAMIC_CACHE_PATTERNS.some(pattern => 
                pattern.test(url.pathname)
              );
              
              if (shouldCache) {
                const responseClone = response.clone();
                caches.open(DYNAMIC_CACHE_NAME)
                  .then(cache => cache.put(request, responseClone));
              }
            }
            return response;
          })
          .catch(error => {
            console.error('[SW] 网络请求失败:', error);
            
            // 对于图片请求，返回默认图片
            if (request.destination === 'image') {
              return new Response(
                '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200"><rect width="200" height="200" fill="#f0f0f0"/><text x="100" y="100" text-anchor="middle" dy=".3em" fill="#999">图片离线</text></svg>',
                { headers: { 'Content-Type': 'image/svg+xml' } }
              );
            }
            
            throw error;
          });
      })
  );
});

// 处理消息事件
self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  
  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({
      version: CACHE_NAME,
      timestamp: new Date().toISOString()
    });
  }
});

// 后台同步事件（如果支持）
if ('sync' in self.registration) {
  self.addEventListener('sync', event => {
    if (event.tag === 'background-sync') {
      console.log('[SW] 执行后台同步');
      // 这里可以添加后台同步逻辑
    }
  });
}

// 推送通知事件（如果需要）
self.addEventListener('push', event => {
  if (event.data) {
    const data = event.data.json();
    const options = {
      body: data.body,
      icon: '/inventory-management-system/icon-192.png',
      badge: '/inventory-management-system/icon-192.png',
      vibrate: [100, 50, 100],
      data: {
        dateOfArrival: Date.now(),
        primaryKey: data.primaryKey
      },
      actions: [
        {
          action: 'explore',
          title: '查看详情',
          icon: '/inventory-management-system/icon-192.png'
        },
        {
          action: 'close',
          title: '关闭',
          icon: '/inventory-management-system/icon-192.png'
        }
      ]
    };
    
    event.waitUntil(
      self.registration.showNotification(data.title, options)
    );
  }
});

// 通知点击事件
self.addEventListener('notificationclick', event => {
  event.notification.close();
  
  if (event.action === 'explore') {
    event.waitUntil(
      clients.openWindow('/inventory-management-system/')
    );
  }
});

console.log('[SW] Service Worker 已加载');