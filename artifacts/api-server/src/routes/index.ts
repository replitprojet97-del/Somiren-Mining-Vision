import { Router, type IRouter } from "express";
import healthRouter from "./health";
import workflowRouter from "./workflow";
import documentDispatchRouter from "./documentDispatch";
import contactRouter from "./contact";
import trackingRouter from "./tracking";
import workspaceRouter from "./workspace";
import collaboratorAuthRouter from "./collaboratorAuth";
import adminWorkspaceRouter from "./adminWorkspace";
import adminTasksRouter from "./adminTasks";
import adminArrearsRouter from "./adminArrears";
import adminSalaryRouter from "./adminSalary";
import adminSenderServicesRouter from "./adminSenderServices";
import privateMediaRouter from "./privateMedia";
import workspaceMessageReadRouter from "./workspaceMessageRead";
import twoFactorRouter from "./twoFactor";
import documentManagementRouter from "./documentManagement";

const router: IRouter = Router();

router.use(healthRouter);
router.use(workflowRouter);
router.use(documentDispatchRouter);
router.use(contactRouter);
router.use(trackingRouter);
router.use(collaboratorAuthRouter);
router.use(twoFactorRouter);
router.use(adminWorkspaceRouter);
router.use(documentManagementRouter);
router.use(adminTasksRouter);
router.use(adminArrearsRouter);
router.use(adminSalaryRouter);
router.use(adminSenderServicesRouter);
router.use(privateMediaRouter);
router.use(workspaceMessageReadRouter);
router.use(workspaceRouter);

export default router;
