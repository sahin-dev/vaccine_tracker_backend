import { PrismaClient } from '@prisma/client';
import { generateVaccinationSchedule } from '../services/vaccination.service.js';
import { getQuestionnaireForChild } from '../services/questionnaire.service.js';

const prisma = new PrismaClient();

export async function addChild(req, res, next) {
  try {
    const { name, gender, dob, birthplace, bloodGroup, notes } = req.body;

    const child = await prisma.child.create({
      data: {
        userId: req.user.id,
        name,
        gender,
        dob: new Date(dob),
        birthplace,
        bloodGroup,
        notes,
      },
    });

    // Auto-generate vaccination schedule based on WHO guidelines and child's DOB
    await generateVaccinationSchedule(child);

    // Get questionnaire for overdue/past vaccines
    const questionnaire = await getQuestionnaireForChild(child);

    res.status(201).json({
      child,
      message: 'Child added. Vaccination schedule generated.',
      questionnaire: questionnaire.length > 0 ? questionnaire : null,
      questionnaireMessage:
        questionnaire.length > 0
          ? `We found ${questionnaire.length} vaccine(s) that may already have been due. Please answer these questions.`
          : null,
    });
  } catch (err) {
    next(err);
  }
}

export async function getChildren(req, res, next) {
  try {
    const children = await prisma.child.findMany({
      where: { userId: req.user.id },
      include: {
        vaccinationLogs: {
          include: { vaccineSchedule: true },
          orderBy: { scheduledDate: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    // Attach summary stats to each child
    const enriched = children.map((child) => {
      const logs = child.vaccinationLogs;
      return {
        ...child,
        stats: {
          total: logs.length,
          done: logs.filter((l) => l.status === 'DONE').length,
          pending: logs.filter((l) => l.status === 'PENDING').length,
          overdue: logs.filter((l) => l.status === 'OVERDUE').length,
          upcoming: logs.filter(
            (l) => l.status === 'PENDING' && new Date(l.scheduledDate) > new Date()
          ).length,
        },
      };
    });

    res.json({ children: enriched });
  } catch (err) {
    next(err);
  }
}

export async function getChild(req, res, next) {
  try {
    const child = await prisma.child.findFirst({
      where: { id: req.params.childId, userId: req.user.id },
      include: {
        vaccinationLogs: {
          include: { vaccineSchedule: true },
          orderBy: { scheduledDate: 'asc' },
        },
      },
    });

    if (!child) return res.status(404).json({ error: 'Child not found' });

    res.json({ child });
  } catch (err) {
    next(err);
  }
}

export async function updateChild(req, res, next) {
  try {
    const { name, gender, dob, birthplace, bloodGroup, notes } = req.body;

    const child = await prisma.child.findFirst({
      where: { id: req.params.childId, userId: req.user.id },
    });
    if (!child) return res.status(404).json({ error: 'Child not found' });

    const updated = await prisma.child.update({
      where: { id: req.params.childId },
      data: { name, gender, dob: dob ? new Date(dob) : undefined, birthplace, bloodGroup, notes },
    });

    res.json({ child: updated });
  } catch (err) {
    next(err);
  }
}

export async function deleteChild(req, res, next) {
  try {
    const child = await prisma.child.findFirst({
      where: { id: req.params.childId, userId: req.user.id },
    });
    if (!child) return res.status(404).json({ error: 'Child not found' });

    await prisma.child.delete({ where: { id: req.params.childId } });
    res.json({ message: 'Child record deleted' });
  } catch (err) {
    next(err);
  }
}
