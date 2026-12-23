// Quản lý: gom các router con (mount tại /api)
import { Router } from 'express';
import { auth } from '../../core/auth.js';
import branches from './branches.js';
import branchShifts from './branch-shifts.js';
import users from './users.js';
import slots from './slots.js';
import dryItems from './dry-items.js';
import slotGroups from './slot-groups.js';

const r = Router();
r.use(auth, branches, branchShifts, users, slotGroups, slots, dryItems);

export default r;
