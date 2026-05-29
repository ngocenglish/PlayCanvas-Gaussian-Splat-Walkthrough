/**
 * CollisionWorld - Temporary Primitive Collision System
 * 
 * This module creates temporary collision geometry using primitive shapes.
 * Architecture is designed to be replaced with scene_collision.glb in the future.
 * 
 * The collision world is completely separate from the visual splat world.
 * - scene.sog = visual only (Gaussian Splat rendering)
 * - collision primitives = physics only
 * 
 * Future: scene_collision.glb will replace these primitives seamlessly
 */

import { 
  Entity, 
  BODYTYPE_STATIC,
  BODYTYPE_DYNAMIC,
  Vec3 
} from 'playcanvas';

/**
 * Default collision configuration
 * Adjust these to match your scene.sog layout
 */
export const DEFAULT_COLLISION_CONFIG = {
  // Floor settings
  floor: {
    size: [50, 0.5, 50],
    position: [0, -0.25, 0],
    friction: 0.5,
    restitution: 0.1
  },
  
  // Wall settings
  walls: [
    // North wall
    { 
      position: [0, 2, -25],
      size: [50, 4, 0.5]
    },
    // South wall
    { 
      position: [0, 2, 25],
      size: [50, 4, 0.5]
    },
    // East wall
    { 
      position: [25, 2, 0],
      size: [0.5, 4, 50]
    },
    // West wall
    { 
      position: [-25, 2, 0],
      size: [0.5, 4, 50]
    }
  ],
  
  // Ramp settings (optional)
  ramps: [
    // Example ramp: { position: [10, 0.5, 10], size: [4, 0.3, 8], rotation: [0, 45, 0] }
  ],
  
  // Obstacle settings (boxes, cylinders, etc.)
  obstacles: [
    // Example obstacle: { position: [5, 0.5, 0], size: [1, 1, 1], type: 'box' }
  ]
};

/**
 * Create the temporary collision world with primitive shapes
 * @param {Object} app - PlayCanvas application
 * @param {Object} config - Collision configuration
 * @returns {Entity} - Parent entity containing all collision geometry
 */
export function createCollisionWorld(app, config = DEFAULT_COLLISION_CONFIG) {
  const collisionWorld = new Entity('CollisionWorld');
  
  // Create floor
  createFloor(app, collisionWorld, config.floor);
  
  // Create walls
  if (config.walls) {
    config.walls.forEach((wallConfig, index) => {
      createWallBox(app, collisionWorld, wallConfig, `Wall_${index}`);
    });
  }
  
  // Create ramps
  if (config.ramps) {
    config.ramps.forEach((rampConfig, index) => {
      createRamp(app, collisionWorld, rampConfig, `Ramp_${index}`);
    });
  }
  
  // Create obstacles
  if (config.obstacles) {
    config.obstacles.forEach((obsConfig, index) => {
      createObstacle(app, collisionWorld, obsConfig, `Obstacle_${index}`);
    });
  }
  
  app.root.addChild(collisionWorld);
  
  console.log('[CollisionWorld] Created temporary collision geometry');
  console.log(`[CollisionWorld] - 1 floor, ${config.walls?.length || 0} walls, ${config.ramps?.length || 0} ramps, ${config.obstacles?.length || 0} obstacles`);
  
  return collisionWorld;
}

/**
 * Create a floor plane with collision
 */
function createFloor(app, parent, config) {
  const floor = new Entity('Floor');
  
  // Visual mesh (can be made invisible)
  floor.addComponent('render', {
    type: 'box',
    material: createFloorMaterial(app)
  });
  
  // Collision shape
  floor.addComponent('collision', {
    type: 'box',
    halfExtents: new Vec3(config.size[0] / 2, config.size[1] / 2, config.size[2] / 2)
  });
  
  // Rigid body (static)
  floor.addComponent('rigidbody', {
    type: BODYTYPE_STATIC,
    friction: config.friction || 0.5,
    restitution: config.restitution || 0.1
  });
  
  floor.setPosition(config.position[0], config.position[1], config.position[2]);
  floor.setLocalScale(config.size[0], config.size[1], config.size[2]);
  
  parent.addChild(floor);
  
  return floor;
}

/**
 * Create a wall box with collision
 */
function createWallBox(app, parent, config, name) {
  const wall = new Entity(name);
  
  // Collision only (no visual by default)
  wall.addComponent('collision', {
    type: 'box',
    halfExtents: new Vec3(config.size[0] / 2, config.size[1] / 2, config.size[2] / 2)
  });
  
  wall.addComponent('rigidbody', {
    type: BODYTYPE_STATIC,
    friction: 0.5,
    restitution: 0.1
  });
  
  wall.setPosition(config.position[0], config.position[1], config.position[2]);
  
  if (config.rotation) {
    wall.setEulerAngles(config.rotation[0], config.rotation[1], config.rotation[2]);
  }
  
  parent.addChild(wall);
  
  return wall;
}

/**
 * Create a ramp with collision
 * Ramps are created by rotating a box
 */
function createRamp(app, parent, config, name) {
  const ramp = new Entity(name);
  
  // Calculate proper dimensions for ramp collision
  const length = config.size[2] || 8;
  const width = config.size[0] || 4;
  const height = config.size[1] || 0.3;
  const angle = config.angle || 15; // degrees
  
  // Collision shape
  ramp.addComponent('collision', {
    type: 'box',
    halfExtents: new Vec3(width / 2, height / 2, length / 2)
  });
  
  ramp.addComponent('rigidbody', {
    type: BODYTYPE_STATIC,
    friction: 0.3, // Lower friction for smooth ramp traversal
    restitution: 0
  });
  
  ramp.setPosition(config.position[0], config.position[1], config.position[2]);
  
  if (config.rotation) {
    ramp.setEulerAngles(config.rotation[0], config.rotation[1], config.rotation[2]);
  } else {
    // Default: slope the ramp
    ramp.setEulerAngles(angle, config.position[2] || 0, 0);
  }
  
  parent.addChild(ramp);
  
  return ramp;
}

/**
 * Create an obstacle (box, sphere, or cylinder)
 */
function createObstacle(app, parent, config, name) {
  const obstacle = new Entity(name);
  
  const type = config.type || 'box';
  
  // Collision shape based on type
  switch (type) {
    case 'sphere':
      obstacle.addComponent('collision', {
        type: 'sphere',
        radius: config.radius || 0.5
      });
      break;
    case 'capsule':
      obstacle.addComponent('collision', {
        type: 'capsule',
        radius: config.radius || 0.4,
        height: config.height || 1.8
      });
      break;
    case 'cylinder':
      obstacle.addComponent('collision', {
        type: 'cylinder',
        radius: config.radius || 0.4,
        height: config.height || 1
      });
      break;
    case 'box':
    default:
      obstacle.addComponent('collision', {
        type: 'box',
        halfExtents: new Vec3(
          (config.size?.[0] || 1) / 2,
          (config.size?.[1] || 1) / 2,
          (config.size?.[2] || 1) / 2
        )
      });
      break;
  }
  
  obstacle.addComponent('rigidbody', {
    type: BODYTYPE_STATIC,
    friction: 0.5,
    restitution: 0.2
  });
  
  obstacle.setPosition(config.position[0], config.position[1], config.position[2]);
  
  parent.addChild(obstacle);
  
  return obstacle;
}

/**
 * Create a simple floor material (semi-transparent for debugging)
 */
function createFloorMaterial(app) {
  // Create material programmatically
  const material = new pc.StandardMaterial();
  material.diffuse = new pc.Color(0.2, 0.2, 0.3);
  material.opacity = 0.3;
  material.blendType = pc.BLEND_NORMAL;
  material.update();
  return material;
}

/**
 * Destroy the collision world
 */
export function destroyCollisionWorld(collisionWorld) {
  if (collisionWorld) {
    collisionWorld.destroy();
    console.log('[CollisionWorld] Destroyed');
  }
}

/**
 * Update collision configuration at runtime
 */
export function updateCollisionConfig(newConfig) {
  return { ...DEFAULT_COLLISION_CONFIG, ...newConfig };
}

// Player capsule collision helper
export const PLAYER_COLLISION = {
  radius: 0.4,
  height: 1.8,
  mass: 1,
  friction: 0.5,
  restitution: 0
};
