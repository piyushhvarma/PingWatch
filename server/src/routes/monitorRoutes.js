const router = require('express').Router();
const validate = require('../middleware/validate');
const requireAuth = require('../middleware/auth');
const asyncHandler = require('../utils/asyncHandler');
const { createMonitorSchema, updateMonitorSchema } = require('../validators/schemas');
const ctrl = require('../controllers/monitorController');

router.use(requireAuth);

router.get('/', asyncHandler(ctrl.list));
router.post('/', validate(createMonitorSchema), asyncHandler(ctrl.create));
router.get('/:id', asyncHandler(ctrl.getOne));
router.patch('/:id', validate(updateMonitorSchema), asyncHandler(ctrl.update));
router.delete('/:id', asyncHandler(ctrl.remove));
router.get('/:id/incidents', asyncHandler(ctrl.incidents));

module.exports = router;
