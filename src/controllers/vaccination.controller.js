import { PrismaClient } from '@prisma/client';
import { markVaccineDone, getUpcomingVaccines } from '../services/vaccination.service.js';
import { submitQuestionnaireResponse } from '../services/questionnaire.service.js';

const prisma = new PrismaClient();

export async function getVaccinationSchedule(req, res, next) {
  try {
    const { childId } = req.params;

    // Verify child belongs to user
    const child = await prisma.child.findFirst({
      where: { id: childId, userId: req.user.id },
    });
    if (!child) return res.status(404).json({ error: 'Child not found' });

    const logs = await prisma.vaccinationLog.findMany({
      where: { childId },
      include: { vaccineSchedule: true },
      orderBy: { scheduledDate: 'asc' },
    });

    // Group by status
    const grouped = {
      overdue: logs.filter((l) => l.status === 'OVERDUE'),
      upcoming: logs.filter(
        (l) =>
          l.status === 'PENDING' && new Date(l.scheduledDate) >= new Date()
      ),
      completed: logs.filter((l) => l.status === 'DONE'),
      skipped: logs.filter((l) => l.status === 'SKIPPED'),
    };

    res.json({ child, schedule: grouped, total: logs.length });
  } catch (err) {
    next(err);
  }
}

export async function markVaccination(req, res, next) {
  try {
    const { logId } = req.params;
    const { administeredDate, administeredBy, clinic, batchNumber, notes } = req.body;

    // Verify ownership
    const log = await prisma.vaccinationLog.findFirst({
      where: { id: logId },
      include: { child: true },
    });

    if (!log || log.child.userId !== req.user.id) {
      return res.status(404).json({ error: 'Vaccination log not found' });
    }

    const updated = await markVaccineDone(logId, {
      administeredDate: administeredDate ? new Date(administeredDate) : new Date(),
      administeredBy,
      clinic,
      batchNumber,
      notes,
    });

    res.json({
      message: 'Vaccination marked as done',
      log: updated,
    });
  } catch (err) {
    next(err);
  }
}

export async function skipVaccination(req, res, next) {
  try {
    const { logId } = req.params;
    const { reason } = req.body;

    const log = await prisma.vaccinationLog.findFirst({
      where: { id: logId },
      include: { child: true },
    });
    if (!log || log.child.userId !== req.user.id) {
      return res.status(404).json({ error: 'Vaccination log not found' });
    }

    const updated = await prisma.vaccinationLog.update({
      where: { id: logId },
      data: { status: 'SKIPPED', notes: reason },
    });

    res.json({ message: 'Vaccination skipped', log: updated });
  } catch (err) {
    next(err);
  }
}

export async function getUpcoming(req, res, next) {
  try {
    // Get all upcoming vaccinations for all children of this user
    const children = await prisma.child.findMany({
      where: { userId: req.user.id },
      select: { id: true },
    });

    const childIds = children.map((c) => c.id);
    const upcoming = await getUpcomingVaccines(childIds, 30); // next 30 days

    res.json({ upcoming });
  } catch (err) {
    next(err);
  }
}

export async function submitQuestionnaire(req, res, next) {
  try {
    const { childId } = req.params;
    const { responses } = req.body;
    // responses: [{ vaccineScheduleId, wasGiven, givenDate?, notes? }]

    const child = await prisma.child.findFirst({
      where: { id: childId, userId: req.user.id },
    });
    if (!child) return res.status(404).json({ error: 'Child not found' });

    const result = await submitQuestionnaireResponse(childId, responses);

    res.json({
      message: 'Questionnaire submitted successfully. Vaccination records updated.',
      updated: result.updated,
      marked: result.marked,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAllVaccines(req, res, next) {
  try {
    const vaccines = await prisma.vaccineSchedule.findMany({
      orderBy: { ageWeeks: 'asc' },
    });
    res.json({ vaccines });
  } catch (err) {
    next(err);
  }
}
