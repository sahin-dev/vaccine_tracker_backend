import { PrismaClient } from '@prisma/client';
import { sendVaccinationReminder } from '../services/email.service.js';

const prisma = new PrismaClient();

export async function getNotifications(req, res, next) {
  try {
    const { page = 1, limit = 20 } = req.query;
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const [notifications, total] = await Promise.all([
      prisma.notificationQueue.findMany({
        where: { userId: req.user.id },
        orderBy: { createdAt: 'desc' },
        skip,
        take: parseInt(limit),
        include: {
          child: { select: { name: true } },
        },
      }),
      prisma.notificationQueue.count({ where: { userId: req.user.id } }),
    ]);

    res.json({
      notifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function retryFailed(req, res, next) {
  try {
    const failed = await prisma.notificationQueue.findMany({
      where: { userId: req.user.id, status: 'FAILED' },
      include: {
        child: { select: { id: true, name: true } },
      },
    });

    let retried = 0;
    for (const notif of failed) {
      try {
        await sendVaccinationReminder(
          req.user.email,
          req.user.name,
          notif.child.name,
          [{ childId: notif.childId, vaccineName: notif.vaccineName, dueDate: notif.dueDate }],
          Math.ceil((new Date(notif.dueDate) - new Date()) / (1000 * 60 * 60 * 24))
        );

        await prisma.notificationQueue.update({
          where: { id: notif.id },
          data: { status: 'SENT', sentAt: new Date() },
        });
        retried++;
      } catch (_) {
        // keep as FAILED
      }
    }

    res.json({ message: `Retried ${retried} of ${failed.length} failed notifications` });
  } catch (err) {
    next(err);
  }
}
