/**
 * CollisionAdapter - Future-Proof Collision Architecture
 * 
 * This module provides an abstraction layer for collision geometry.
 * Currently uses primitive colliders, but is designed to seamlessly
 * swap to scene_collision.glb when available.
 * 
 * Architecture:
 * - loadCollisionWorld(): Entry point - tries GLB first, falls back to primitives
 * - CollisionWorldGLB: Loads and processes collision mesh from GLB
 * - PrimitiveColliders: Current temporary implementation
 * 
 * Usage:
 *   const collisionSystem = await CollisionAdapter.loadCollisionWorld(app, {
 *     glbPath: '/models/scene_collision.glb',
 *     fallbackToPrimitives: true,
 *     usePrimitives: true  // Set to false when GLB is available
 *   });
 */

import { Entity, BODYTYPE_STATIC } from 'playcanvas';
import { createCollisionWorld, DEFAULT_COLLISION_CONFIG } from './CollisionWorld.js';

/**
 * Collision adapter configuration
 */
export const CollisionAdapterConfig = {
  // Path to the collision GLB (when available)
  glbPath: '/models/scene_collision.glb',
  
  // Whether to use primitives as fallback
  fallbackToPrimitives: true,
  
  // Which system to use (can be 'primitives' or 'glb')
  // Set to 'primitives' for now, change to 'glb' when GLB is ready
  useSystem: 'primitives',
  
  // GLB settings
  glbSettings: {
    // Scale factor for collision mesh
    scale: [1, 1, 1],
    // Offset position
    offset: [0, 0, 0],
    // Only use meshes with this name prefix as colliders
    meshPrefix: 'collision_',
    // Create compound colliders from mesh children
    compoundFromChildren: true
  },
  
  // Primitive settings
  primitiveSettings: DEFAULT_COLLISION_CONFIG
};

/**
 * Main entry point for loading collision world
 * @param {Object} app - PlayCanvas application
 * @param {Object} options - Configuration options
 * @returns {Object} - Collision world entity and adapter interface
 */
export async function loadCollisionWorld(app, options = {}) {
  const config = { ...CollisionAdapterConfig, ...options };
  
  console.log('[CollisionAdapter] Loading collision world...');
  console.log(`[CollisionAdapter] Using system: ${config.useSystem}`);
  
  // Choose collision system
  if (config.useSystem === 'glb') {
    try {
      return await loadCollisionFromGLB(app, config);
    } catch (error) {
      console.warn('[CollisionAdapter] GLB loading failed, falling back to primitives');
      if (config.fallbackToPrimitives) {
        return loadCollisionFromPrimitives(app, config);
      }
      throw error;
    }
  } else {
    return loadCollisionFromPrimitives(app, config);
  }
}

/**
 * Load collision world from GLB file
 * This is the future-proof method that will be used when scene_collision.glb is available
 */
async function loadCollisionFromGLB(app, config) {
  console.log('[CollisionAdapter] Loading collision from GLB...');
  
  const collisionRoot = new Entity('CollisionWorld_GLB');
  
  // Load the GLB model
  const asset = await loadGLBAsset(app, config.glbPath);
  
  if (!asset) {
    throw new Error(`Failed to load collision GLB: ${config.glbPath}`);
  }
  
  // Process GLB for collision
  await processGLBColliders(app, collisionRoot, asset, config.glbSettings);
  
  // Add to scene
  app.root.addChild(collisionRoot);
  
  console.log('[CollisionAdapter] Collision GLB loaded successfully');
  
  return {
    root: collisionRoot,
    type: 'glb',
    destroy: () => collisionRoot.destroy(),
    update: () => {} // No update needed for static colliders
  };
}

/**
 * Load GLB asset with promise-based loading
 */
function loadGLBAsset(app, url) {
  return new Promise((resolve, reject) => {
    app.assets.loadFromUrl(
      url,
      'model',
      (err, asset) => {
        if (err) {
          reject(err);
        } else {
          resolve(asset);
        }
      }
    );
  });
}

/**
 * Process GLB model and create collision from it
 */
async function processGLBColliders(app, parent, asset, settings) {
  const entity = new Entity('CollisionModel');
  
  entity.addComponent('render', {
    type: 'asset',
    asset: asset
  });
  
  // Scale/position from settings
  entity.setPosition(settings.offset[0], settings.offset[1], settings.offset[2]);
  entity.setLocalScale(settings.scale[0], settings.scale[1], settings.scale[2]);
  
  // For collision, we would typically:
  // 1. Iterate through mesh instances
  // 2. Create compound colliders for each
  // 3. Make them static rigid bodies
  
  // Note: This is a placeholder implementation
  // In production, you would use a physics engine utility to
  // generate colliders from mesh geometry
  
  parent.addChild(entity);
}

/**
 * Load collision world using primitive shapes (current implementation)
 */
function loadCollisionFromPrimitives(app, config) {
  console.log('[CollisionAdapter] Loading primitive colliders...');
  
  const collisionRoot = createCollisionWorld(app, config.primitiveSettings);
  
  return {
    root: collisionRoot,
    type: 'primitives',
    destroy: () => collisionRoot.destroy(),
    update: () => {} // No update needed for static colliders
  };
}

/**
 * Create a player capsule collider entity
 * This can be used for physics-based player movement
 */
export function createPlayerCapsule(app) {
  const player = new Entity('Player');
  
  // Capsule collision
  player.addComponent('collision', {
    type: 'capsule',
    radius: 0.4,
    height: 1.8
  });
  
  // Kinematic rigid body (controlled by script, but can be pushed by physics)
  player.addComponent('rigidbody', {
    type: BODYTYPE_STATIC, // Change to DYNAMIC if using physics-based movement
    mass: 1,
    friction: 0.5,
    restitution: 0
  });
  
  // Camera as child (for FPS view)
  const camera = new Entity('Camera');
  camera.addComponent('camera', {
    fov: 75,
    nearClip: 0.1,
    farClip: 1000,
    clearColor: new pc.Color(0.05, 0.05, 0.1)
  });
  camera.setLocalPosition(0, 1.6, 0); // Eye height
  player.addChild(camera);
  
  // Direction indicator (optional, for debugging)
  const indicator = new Entity('ForwardIndicator');
  indicator.addComponent('render', {
    type: 'cone'
  });
  indicator.setLocalPosition(0, 0.5, -1);
  indicator.setLocalScale(0.2, 0.4, 0.2);
  indicator.setLocalEulerAngles(90, 0, 0);
  player.addChild(indicator);
  
  return { player, camera };
}

/**
 * Collision layer manager
 * Helps separate collision groups for different systems
 */
export const CollisionLayers = {
  DEFAULT: 0,
  GAUSSIAN_SPLAT: 1, // Splats should not collide with anything
  PLAYER: 2,
  WORLD: 3,
  TRIGGERS: 4
};

/**
 * Set up collision layers and filtering
 */
export function setupCollisionLayers(app) {
  // Set up layer names
  app.scene.layers.getLayerByIndex(CollisionLayers.GAUSSIAN_SPLAT)?.name = 'GaussianSplat';
  app.scene.layers.getLayerByIndex(CollisionLayers.PLAYER)?.name = 'Player';
  app.scene.layers.getLayerByIndex(CollisionLayers.WORLD)?.name = 'World';
  
  console.log('[CollisionAdapter] Collision layers configured');
}
