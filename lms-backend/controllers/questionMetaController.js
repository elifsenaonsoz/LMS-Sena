const prisma = require('../prisma/client');

const listCategories = async (req, res) => {
  try {
    const categories = await prisma.questionCategory.findMany({
      orderBy: { name: 'asc' },
    });
    return res.json(categories);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch categories' });
  }
};

const createCategory = async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'name is required' });
    const created = await prisma.questionCategory.create({ data: { name } });
    return res.status(201).json(created);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create category' });
  }
};

const deleteCategory = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'id must be an integer > 0' });
    }
    await prisma.questionCategory.delete({ where: { id } });
    return res.json({ ok: true, deletedCategoryId: id });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to delete category' });
  }
};

const listTags = async (req, res) => {
  try {
    const tags = await prisma.questionTag.findMany({ orderBy: { name: 'asc' } });
    return res.json(tags);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to fetch tags' });
  }
};

const createTag = async (req, res) => {
  try {
    const name = typeof req.body.name === 'string' ? req.body.name.trim() : '';
    if (!name) return res.status(400).json({ error: 'name is required' });
    const created = await prisma.questionTag.create({ data: { name } });
    return res.status(201).json(created);
  } catch (error) {
    return res.status(500).json({ error: 'Failed to create tag' });
  }
};

const deleteTag = async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'id must be an integer > 0' });
    }
    await prisma.questionTag.delete({ where: { id } });
    return res.json({ ok: true, deletedTagId: id });
  } catch (error) {
    return res.status(500).json({ error: 'Failed to delete tag' });
  }
};

module.exports = {
  listCategories,
  createCategory,
  deleteCategory,
  listTags,
  createTag,
  deleteTag,
};
