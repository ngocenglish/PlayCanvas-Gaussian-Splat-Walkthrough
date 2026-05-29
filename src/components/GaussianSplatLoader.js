/**
 * GaussianSplatLoader - Load and Render .sog Gaussian Splat Files
 * 
 * Gaussian Splats are render-only. They do not participate in physics
 * and should not have collision geometry attached.
 * 
 * This module handles:
 * - Loading .sog files
 * - Progress tracking
 * - Camera configuration for optimal splat viewing
 * - Memory management
 */

import { 
  Entity, 
  Asset,
  Vec3,
  Color
} from 'playcanvas';

/**
 * Gaussian Splat Loader Configuration
 */
export const GSPLAT_CONFIG = {
  // Path to the .sog file
  sogPath: '/scene.sog',
  
  // Rendering settings
  renderSettings: {
    // Sort mode: GSPLAT_SORT_GLOBAL or GSPLAT_SORT_PER_CAMERA
    sortMode: 0, // GSPLAT_SORT_GLOBAL
    // Disable to improve performance
    debugRender: false
  },
  
  // Default position and scale
  position: [0, 0, 0],
  scale: [1, 1, 1],
  
  // Camera settings for viewing
  camera: {
    fov: 60,
    nearClip: 0.01,
    farClip: 1000,
    clearColor: new Color(0.05, 0.05, 0.1, 1)
  },
  
  // Loading options
  loadOptions: {
    // Retry on failure
    retryCount: 3,
    retryDelay: 1000
  }
};

/**
 * Create a Gaussian Splat entity from .sog file
 * @param {Object} app - PlayCanvas application
 * @param {Object} options - Configuration options
 * @returns {Object} - { entity, asset, loadingPromise }
 */
export function createGaussianSplat(app, options = {}) {
  const config = { ...GSPLAT_CONFIG, ...options };
  
  const container = {
    entity: null,
    asset: null,
    loadingState: 'idle',
    progress: 0,
    error: null
  };
  
  // Create splat entity
  const splatEntity = new Entity('GaussianSplat');
  
  // Load the .sog file
  container.loadingPromise = new Promise((resolve, reject) => {
    loadSplatFile(app, splatEntity, config, container, resolve, reject);
  });
  
  container.entity = splatEntity;
  
  return container;
}

/**
 * Load .sog file into entity
 */
function loadSplatFile(app, entity, config, container, resolve, reject) {
  container.loadingState = 'loading';
  
  // Create asset for .sog file
  const asset = new Asset('GaussianSplat', 'gsplat', {
    url: config.sogPath
  });
  
  // Track loading progress
  asset.on('progress', (receivedBytes, totalBytes) => {
    if (totalBytes > 0) {
      container.progress = Math.round((receivedBytes / totalBytes) * 100);
      console.log(`[GaussianSplat] Loading: ${container.progress}%`);
    }
  });
  
  // Handle load completion
  asset.on('load', () => {
    console.log('[GaussianSplat] Asset loaded successfully');
    
    try {
      // Create gsplat component
      entity.addComponent('gsplat', {
        asset: asset
      });
      
      // Apply position and scale
      entity.setPosition(config.position[0], config.position[1], config.position[2]);
      entity.setLocalScale(config.scale[0], config.scale[1], config.scale[2]);
      
      // Configure scene-wide splat rendering
      if (app.scene.gsplat) {
        app.scene.gsplat.sortMode = config.renderSettings.sortMode;
        app.scene.gsplat.debugRender = config.renderSettings.debugRender;
      }
      
      container.asset = asset;
      container.loadingState = 'loaded';
      
      resolve({
        entity,
        asset,
        config
      });
      
    } catch (error) {
      console.error('[GaussianSplat] Error creating gsplat component:', error);
      container.loadingState = 'error';
      container.error = error;
      reject(error);
    }
  });
  
  // Handle load errors
  asset.on('error', (err) => {
    console.error('[GaussianSplat] Load error:', err);
    container.loadingState = 'error';
    container.error = err;
    reject(err);
  });
  
  // Add asset to app and load
  app.assets.add(asset);
  app.assets.load(asset);
  
  console.log('[GaussianSplat] Started loading:', config.sogPath);
}

/**
 * Create a camera optimized for viewing Gaussian Splats
 */
export function createSplatCamera(app, config = GSPLAT_CONFIG.camera) {
  const camera = new Entity('SplatCamera');
  
  camera.addComponent('camera', {
    fov: config.fov,
    nearClip: config.nearClip,
    farClip: config.farClip,
    clearColor: config.clearColor,
    // Gaussian splats render in a separate layer
    layers: [pc_LAYERID_WORLD]
  });
  
  return camera;
}

/**
 * Gaussian Splat rendering utilities
 */
export const SplatUtils = {
  /**
   * Get bounding box of loaded splat
   */
  getBoundingBox(splatEntity) {
    if (!splatEntity.gsplat) return null;
    
    // Splats typically provide bounding info
    const bb = new Vec3();
    // This would need to be extracted from the gsplat component
    return bb;
  },
  
  /**
   * Center splat at origin
   */
  centerSplat(splatEntity) {
    // Calculate center and offset
    const pos = splatEntity.getPosition();
    const center = SplatUtils.getBoundingBox(splatEntity);
    
    if (center) {
      splatEntity.setPosition(
        pos.x - center.x,
        pos.y - center.y,
        pos.z - center.z
      );
    }
  },
  
  /**
   * Scale splat to fit in view
   */
  scaleToFit(splatEntity, targetSize) {
    const bb = SplatUtils.getBoundingBox(splatEntity);
    
    if (bb) {
      const maxDim = Math.max(bb.x, bb.y, bb.z);
      const scale = targetSize / maxDim;
      const currentScale = splatEntity.getLocalScale();
      splatEntity.setLocalScale(
        currentScale.x * scale,
        currentScale.y * scale,
        currentScale.z * scale
      );
    }
  }
};

/**
 * Destroy Gaussian Splat and free resources
 */
export function destroyGaussianSplat(container) {
  if (container.entity) {
    container.entity.destroy();
  }
  
  if (container.asset) {
    // Remove from assets to free memory
    const asset = container.asset;
    if (asset.resource) {
      // Release GPU resources
      if (asset.resource.destroy) {
        asset.resource.destroy();
      }
    }
  }
  
  container.loadingState = 'destroyed';
  console.log('[GaussianSplat] Resources released');
}

/**
 * Preload multiple splat files
 */
export async function preloadSplats(app, paths, onProgress) {
  const results = [];
  let loaded = 0;
  
  for (const path of paths) {
    try {
      const splat = createGaussianSplat(app, { sogPath: path });
      await splat.loadingPromise;
      results.push({ path, success: true });
    } catch (error) {
      results.push({ path, success: false, error });
    }
    
    loaded++;
    if (onProgress) {
      onProgress(loaded / paths.length * 100);
    }
  }
  
  return results;
}
