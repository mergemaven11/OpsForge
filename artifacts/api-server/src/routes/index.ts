import { Router, type IRouter } from "express";
import healthRouter from "./health";
import opsforgeRouter from "./opsforge";

const router: IRouter = Router();

router.use(healthRouter);
router.use(opsforgeRouter);

export default router;
