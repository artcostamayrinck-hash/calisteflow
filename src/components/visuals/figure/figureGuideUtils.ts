import type { Point2D, SkeletonJoints } from './types';
import type { PoseJoints } from './referenceEngine';

export interface GuideJoints {
  head: Point2D;
  shoulder: Point2D;
  elbow: Point2D;
  wrist: Point2D;
  hip: Point2D;
  knee: Point2D;
  ankle: Point2D;
  toe: Point2D;
}

export function fromReferenceJoints(joints: PoseJoints): GuideJoints {
  return {
    head: joints.hd,
    shoulder: joints.S,
    elbow: joints.E,
    wrist: joints.W,
    hip: joints.H,
    knee: joints.K,
    ankle: joints.A,
    toe: joints.T,
  };
}

export function fromSkeletonJoints(joints: SkeletonJoints): GuideJoints {
  return {
    head: joints.head,
    shoulder: joints.shoulder,
    elbow: joints.elbow,
    wrist: joints.wrist,
    hip: joints.hip,
    knee: joints.knee,
    ankle: joints.ankle,
    toe: joints.toe,
  };
}
