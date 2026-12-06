const api = require('../../utils/api');
const { todayIso } = require('../../utils/format');

Page({
  data: {
    pageMode: 'manual',
    editingId: '',
    type: 'expense',
    amount: '',
    quickAmounts: [20, 50, 100, 200, 500],
    categoryId: '',
    memberId: '',
    occurredOn: todayIso(),
    note: '',
    isFixed: false,
    saving: false,
    generalCats: [],
    parentingCats: [],
    renovationCats: [],
    incomeCats: [],
    expenseCats: [],
    expenseCatNames: [],
    members: [],
    ocrPreview: '',
    ocrScanning: false,
    ocrRows: [],
  },

  onLoad(options) {
    const app = getApp();
    const cats = app.globalData.categories || [];
    const members = app.globalData.members || [];
    const curMemberId = app.globalData.member ? app.globalData.member.id : members[0]?.id || '';

    const expenseCats = cats.filter((c) => c.type === 'expense');
    const generalCats = expenseCats.filter(
      (c) => c.groupName !== 'parenting' && c.groupName !== 'renovation'
    );
    const parentingCats = expenseCats.filter((c) => c.groupName === 'parenting');
    const renovationCats = expenseCats.filter((c) => c.groupName === 'renovation');
    const incomeCats = cats.filter((c) => c.type === 'income');

    const update = {
      expenseCats,
      expenseCatNames: expenseCats.map((c) => c.name),
      generalCats,
      parentingCats,
      renovationCats,
      incomeCats,
      members,
      memberId: curMemberId,
      categoryId: options.catId || expenseCats[0]?.id || '',
    };

    if (options.mode === 'ocr') {
      update.pageMode = 'ocr';
    }

    if (options.edit) {
      try {
        const tx = JSON.parse(decodeURIComponent(options.edit));
        update.editingId = tx.id;
        update.type = tx.type;
        update.amount = (tx.amountCents / 100).toFixed(2);
        update.categoryId = tx.category.id;
        update.memberId = tx.member.id;
        update.occurredOn = tx.occurredOn;
        update.note = tx.note || '';
        update.isFixed = Boolean(tx.isFixed);
        wx.setNavigationBarTitle({ title: '编辑账单' });
      } catch (e) {}
    }

    this.setData(update);
  },

  setPageMode(e) {
    this.setData({ pageMode: e.currentTarget.dataset.mode });
  },

  setType(e) {
    const type = e.currentTarget.dataset.type;
    const pool = type === 'expense' ? this.data.expenseCats : this.data.incomeCats;
    this.setData({
      type,
      categoryId: pool[0]?.id || '',
    });
  },

  onInput(e) {
    this.setData({ [e.currentTarget.dataset.key]: e.detail.value });
  },

  pickAmount(e) {
    this.setData({ amount: String(e.currentTarget.dataset.val) });
  },

  pickCat(e) {
    this.setData({ categoryId: e.currentTarget.dataset.id });
  },

  pickMember(e) {
    this.setData({ memberId: e.currentTarget.dataset.id });
  },

  onDateChange(e) {
    this.setData({ occurredOn: e.detail.value });
  },

  onFixedChange(e) {
    this.setData({ isFixed: e.detail.value });
  },

  async submit(keepOpen) {
    const { editingId, type, amount, categoryId, memberId, occurredOn, note, isFixed, saving } =
      this.data;
    if (saving) return;
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      wx.showToast({ title: '请输入大于 0 的金额', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    try {
      const payload = {
        type,
        amountCents: Math.round(num * 100),
        categoryId,
        memberId,
        occurredOn,
        note: note.trim(),
        isFixed: type === 'expense' ? isFixed : false,
      };
      if (editingId) {
        await api.updateTransaction(editingId, payload);
        wx.showToast({ title: '已更新', icon: 'success' });
        wx.navigateBack();
      } else {
        await api.createTransaction(payload);
        wx.showToast({ title: '已入账', icon: 'success' });
        if (keepOpen) {
          this.setData({ amount: '', note: '' });
        } else {
          wx.navigateBack();
        }
      }
    } catch (err) {
      wx.showToast({ title: err.message || '保存失败', icon: 'none' });
    } finally {
      this.setData({ saving: false });
    }
  },

  saveClose() {
    this.submit(false);
  },

  saveAndMore() {
    this.submit(true);
  },

  chooseScreenshot() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const tempPath = res.tempFiles[0].tempFilePath;
        this.setData({ ocrPreview: tempPath, ocrScanning: true, ocrRows: [] });
        const fs = wx.getFileSystemManager();
        fs.readFile({
          filePath: tempPath,
          encoding: 'base64',
          success: async (fileRes) => {
            try {
              const ext = tempPath.toLowerCase().endsWith('.png') ? 'png' : 'jpeg';
              const dataUrl = `data:image/${ext};base64,${fileRes.data}`;
              const parsed = await api.parseReceipt(dataUrl);
              const expCats = this.data.expenseCats;
              const rows = (parsed.items || []).map((item, i) => {
                const idx = Math.max(
                  0,
                  expCats.findIndex((c) => c.id === item.categoryId)
                );
                return {
                  localId: `${Date.now()}-${i}`,
                  note: item.note,
                  amountYuan: (item.amountCents / 100).toFixed(2),
                  catIdx: idx,
                };
              });
              this.setData({
                ocrRows: rows,
                occurredOn: parsed.date || this.data.occurredOn,
              });
              if (rows.length === 0) {
                wx.showToast({ title: '未识别到明确金额，请换张清晰截图', icon: 'none' });
              }
            } catch (err) {
              wx.showToast({ title: err.message || '识别失败', icon: 'none' });
            } finally {
              this.setData({ ocrScanning: false });
            }
          },
        });
      },
    });
  },

  onOcrNote(e) {
    const id = e.currentTarget.dataset.id;
    const rows = this.data.ocrRows.map((r) => (r.localId === id ? { ...r, note: e.detail.value } : r));
    this.setData({ ocrRows: rows });
  },

  onOcrAmt(e) {
    const id = e.currentTarget.dataset.id;
    const rows = this.data.ocrRows.map((r) =>
      r.localId === id ? { ...r, amountYuan: e.detail.value } : r
    );
    this.setData({ ocrRows: rows });
  },

  onOcrCat(e) {
    const id = e.currentTarget.dataset.id;
    const idx = Number(e.detail.value);
    const rows = this.data.ocrRows.map((r) => (r.localId === id ? { ...r, catIdx: idx } : r));
    this.setData({ ocrRows: rows });
  },

  delOcrRow(e) {
    const id = e.currentTarget.dataset.id;
    this.setData({ ocrRows: this.data.ocrRows.filter((r) => r.localId !== id) });
  },

  async saveAllOcr() {
    const { ocrRows, expenseCats, memberId, occurredOn, saving } = this.data;
    if (saving) return;
    const valid = ocrRows.filter((r) => Number(r.amountYuan) > 0 && expenseCats[r.catIdx]);
    if (valid.length === 0) {
      wx.showToast({ title: '没有有效记录', icon: 'none' });
      return;
    }
    this.setData({ saving: true });
    try {
      for (const r of valid) {
        await api.createTransaction({
          type: 'expense',
          amountCents: Math.round(Number(r.amountYuan) * 100),
          categoryId: expenseCats[r.catIdx].id,
          memberId,
          occurredOn,
          note: r.note.trim(),
        });
      }
      wx.showToast({ title: `已自动入账 ${valid.length} 笔`, icon: 'success' });
      wx.navigateBack();
    } catch (err) {
      wx.showToast({ title: err.message || '入账失败', icon: 'none' });
    } finally {
      this.setData({ saving: false });
    }
  },
});
