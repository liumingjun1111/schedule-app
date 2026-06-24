// ============================================================
//  配置 & 初始数据
// ============================================================
// const supabaseClient_URL = 'https://kdnguvxubactfmxnepil.supabaseClient.co';
// const supabaseClient_ANON_KEY = 'sb_publishable_WOKYBIVyQSWbqGJLU57UzA_jYBpp2Fi';
// const supabaseClientClient = window.supabaseClient.createClient(supabaseClient_URL, supabaseClient_ANON_KEY);
// const ADMIN_PASSWORD = 'admin123'; // 🔑 管理员密码，请自行修改
import { createClient } from '@supabase/supabase-js';

const ADMIN_PASSWORD = 'admin123';
const SUPABASE_URL = 'https://kdnguvxubactfmxnepil.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_WOKYBIVyQSWbqGJLU57UzA_jYBpp2Fi';

const supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const EXPERTS = [
    { name: '宁', dept: '内科' },
    { name: '王艺帆', dept: '外科' },
    { name: '李向阳', dept: '骨科' },
    { name: '谢道鹏', dept: '儿科' },
    { name: '张玉成', dept: '中医科' },
];

const TIME_SLOTS = [
    { id: 't1', label: '09:00-10:00' },
    { id: 't2', label: '10:00-11:00' },
    { id: 't3', label: '11:00-12:00' },
    { id: 't4', label: '14:00-15:00' },
    { id: 't5', label: '15:00-16:00' },
    { id: 't6', label: '16:00-17:00' },
];

// 生成日期范围（固定为 2026年6月）
function generateDateRange() {
    const start = new Date(2026, 5, 1);
    const end = new Date(2026, 5, 30);
    const dates = [];
    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
        dates.push(new Date(d));
    }
    return dates;
}
const allDates = generateDateRange();

// ============================================================
//  状态变量
// ============================================================

let schedule = {};       // 内存中的数据结构：{ expert: { date: [event, ...] } }
let isAdmin = false;
let currentModal = null; // { expert, dateStr }

// ============================================================
//  数据操作（对接 supabaseClient）
// ============================================================

// 从 supabaseClient 加载全部数据
async function loadSchedule() {
    const { data, error } = await supabaseClient
        .from('schedules')
        .select('expert, date, event');
    if (error) {
        console.error('加载失败', error);
        alert('数据加载失败，请检查网络或 supabaseClient 配置');
        return;
    }
    // 转换为内存结构
    const newSchedule = {};
    data.forEach(item => {
        if (!newSchedule[item.expert]) newSchedule[item.expert] = {};
        if (!newSchedule[item.expert][item.date]) newSchedule[item.expert][item.date] = [];
        newSchedule[item.expert][item.date].push(item.event);
    });
    // 确保所有专家都有对象（即使无数据）
    EXPERTS.forEach(exp => {
        if (!newSchedule[exp.name]) newSchedule[exp.name] = {};
    });
    schedule = newSchedule;
    renderTable();
}

// 添加事件到 supabaseClient
async function addEventToDB(expert, date, eventText) {
    const { error } = await supabaseClient
        .from('schedules')
        .insert([{ expert, date, event: eventText }]);
    if (error) {
        alert('添加失败：' + error.message);
        return false;
    }
    // 更新本地内存
    if (!schedule[expert]) schedule[expert] = {};
    if (!schedule[expert][date]) schedule[expert][date] = [];
    schedule[expert][date].push(eventText);
    renderTable();
    return true;
}

// 从 supabaseClient 删除事件
async function deleteEventFromDB(expert, date, eventText) {
    const { error } = await supabaseClient
        .from('schedules')
        .delete()
        .eq('expert', expert)
        .eq('date', date)
        .eq('event', eventText);
    if (error) {
        alert('删除失败：' + error.message);
        return false;
    }
    // 更新本地内存
    const events = schedule[expert]?.[date];
    if (events) {
        const idx = events.indexOf(eventText);
        if (idx !== -1) events.splice(idx, 1);
        if (events.length === 0) delete schedule[expert][date];
        if (Object.keys(schedule[expert]).length === 0) delete schedule[expert];
    }
    renderTable();
    return true;
}

// 工具函数
function formatDate(d) {
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function getEvents(expert, dateStr) {
    return schedule[expert]?.[dateStr] || [];
}

function isTimeSlotBooked(events, timeLabel) {
    return events.some(ev => ev.includes(timeLabel));
}

// ============================================================
//  渲染表格
// ============================================================

function renderTable() {
    let theadHtml = '<tr><th class="row-header">专家 \\ 日期</th>';
    allDates.forEach(d => {
        const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
        const wd = weekdays[d.getDay()];
        const month = d.getMonth() + 1;
        const day = d.getDate();
        theadHtml += `<th>
                            <span class="date-num">${day}</span>
                            <span class="date-week">${wd}</span>
                            <span class="date-month">${month}月</span>
                        </th>`;
    });
    theadHtml += '</tr>';
    document.getElementById('tableHead').innerHTML = theadHtml;

    let tbodyHtml = '';
    EXPERTS.forEach(exp => {
        tbodyHtml += `<tr><td class="row-header">${exp.name}<span class="expert-dept">${exp.dept}</span></td>`;
        allDates.forEach(d => {
            const dateStr = formatDate(d);
            const events = getEvents(exp.name, dateStr);
            let cellContent = '';
            if (events.length === 0) {
                cellContent = '<span class="empty">—</span>';
            } else if (events.length === 1) {
                const ev = events[0];
                const isBook = TIME_SLOTS.some(t => ev.includes(t.label));
                const cls = isBook ? 'event-tag booked' : 'event-tag';
                cellContent = `<span class="${cls}">${ev}</span>`;
            } else {
                const first = events[0];
                cellContent = `<span class="event-tag multiple">${first} …</span>`;
            }
            tbodyHtml += `<td class="cell" data-expert="${exp.name}" data-date="${dateStr}">${cellContent}</td>`;
        });
        tbodyHtml += '</tr>';
    });
    document.getElementById('tableBody').innerHTML = tbodyHtml;

    // 绑定点击事件
    document.querySelectorAll('.cell').forEach(td => {
        td.addEventListener('click', function() {
            const expert = this.dataset.expert;
            const dateStr = this.dataset.date;
            openModal(expert, dateStr);
        });
    });
}

// ============================================================
//  模态框
// ============================================================

function openModal(expert, dateStr) {
    currentModal = { expert, dateStr };
    const events = getEvents(expert, dateStr);

    const d = new Date(dateStr + 'T00:00:00');
    const displayDate = `${d.getMonth()+1}月${d.getDate()}日`;
    document.getElementById('modalTitle').innerHTML = `${expert} <small>${displayDate}</small>`;

    renderEventList(events, expert, dateStr);
    renderTimeSlots(events, expert, dateStr);

    const adminSection = document.getElementById('adminSection');
    adminSection.style.display = isAdmin ? 'block' : 'none';
    if (isAdmin) {
        document.getElementById('adminNewEvent').value = '';
    }

    document.getElementById('bookForm').classList.remove('show');
    document.getElementById('modalOverlay').classList.add('show');
}

function renderEventList(events, expert, dateStr) {
    const container = document.getElementById('eventListContainer');
    if (events.length === 0) {
        container.innerHTML = '<span style="color:#8a9bb5; font-size:13px;">暂无安排</span>';
        return;
    }
    let html = '';
    events.forEach((ev, idx) => {
        const delBtn = isAdmin ? `<button class="del-btn" data-index="${idx}" title="删除">✕</button>` : '';
        html += `<span class="event-item">${ev} ${delBtn}</span>`;
    });
    container.innerHTML = html;

    if (isAdmin) {
        container.querySelectorAll('.del-btn').forEach(btn => {
            btn.addEventListener('click', async function(e) {
                e.stopPropagation();
                const idx = parseInt(this.dataset.index);
                if (currentModal) {
                    const { expert, dateStr } = currentModal;
                    const events = getEvents(expert, dateStr);
                    if (events.length > idx) {
                        const eventText = events[idx];
                        await deleteEventFromDB(expert, dateStr, eventText);
                        // 删除后重新打开模态框刷新
                        openModal(expert, dateStr);
                    }
                }
            });
        });
    }
}

function renderTimeSlots(events, expert, dateStr) {
    const container = document.getElementById('timeSlotContainer');
    let html = '';
    TIME_SLOTS.forEach(slot => {
        const booked = isTimeSlotBooked(events, slot.label);
        html += `<div class="time-slot ${booked ? 'disabled' : ''}">
                            <span class="label">${slot.label}</span>
                            <span class="status">${booked ? '已约' : '可预约'}</span>
                            ${!booked ? `<button class="btn-book" data-time="${slot.label}" data-expert="${expert}" data-date="${dateStr}">预约</button>` : ''}
                        </div>`;
    });
    container.innerHTML = html;

    container.querySelectorAll('.btn-book').forEach(btn => {
        btn.addEventListener('click', function(e) {
            e.stopPropagation();
            const timeLabel = this.dataset.time;
            const expert = this.dataset.expert;
            const dateStr = this.dataset.date;
            const form = document.getElementById('bookForm');
            form.dataset.time = timeLabel;
            form.dataset.expert = expert;
            form.dataset.date = dateStr;
            form.classList.add('show');
            document.getElementById('bookName').value = '';
            document.getElementById('bookPhone').value = '';
            document.getElementById('bookName').focus();
        });
    });
}

// ============================================================
//  预约提交
// ============================================================

document.getElementById('bookSubmitBtn').addEventListener('click', async function() {
    const form = document.getElementById('bookForm');
    const timeLabel = form.dataset.time;
    const expert = form.dataset.expert;
    const dateStr = form.dataset.date;
    if (!timeLabel || !expert || !dateStr) return;

    const name = document.getElementById('bookName').value.trim();
    const phone = document.getElementById('bookPhone').value.trim();
    if (!name) { alert('请输入姓名'); return; }
    if (!phone) { alert('请输入电话'); return; }
    if (!/^1\d{10}$/.test(phone)) { alert('请输入有效的11位手机号'); return; }

    // 二次确认是否已被占用
    const currentEvents = getEvents(expert, dateStr);
    if (isTimeSlotBooked(currentEvents, timeLabel)) {
        alert('该时段已被预约，请刷新重试');
        return;
    }

    const newEvent = `${timeLabel} ${name}`;
    const success = await addEventToDB(expert, dateStr, newEvent);
    if (success) {
        // 重新打开模态框刷新
        openModal(expert, dateStr);
        form.classList.remove('show');
    }
});

document.getElementById('bookCancelBtn').addEventListener('click', function() {
    document.getElementById('bookForm').classList.remove('show');
});

// ============================================================
//  管理员操作
// ============================================================

document.getElementById('adminAddBtn').addEventListener('click', async function() {
    if (!isAdmin || !currentModal) return;
    const input = document.getElementById('adminNewEvent');
    const text = input.value.trim();
    if (!text) { alert('请输入安排内容'); return; }
    const { expert, dateStr } = currentModal;
    const success = await addEventToDB(expert, dateStr, text);
    if (success) {
        openModal(expert, dateStr);
        input.value = '';
    }
});

document.getElementById('adminNewEvent').addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('adminAddBtn').click();
    }
});

// ============================================================
//  管理员模式切换（带密码验证）
// ============================================================

const adminSwitch = document.getElementById('adminSwitch');
const modeBadge = document.getElementById('modeBadge');

adminSwitch.addEventListener('click', function() {
    if (isAdmin) {
        isAdmin = false;
        this.classList.remove('active');
        modeBadge.textContent = '普通用户 (只读+预约)';
        modeBadge.className = 'badge';
    } else {
        const pwd = prompt('请输入管理员密码以编辑排班：');
        if (pwd === ADMIN_PASSWORD) {
            isAdmin = true;
            this.classList.add('active');
            modeBadge.textContent = '管理员 (可编辑)';
            modeBadge.className = 'badge admin';
        } else if (pwd !== null) {
            alert('密码错误，无权限');
        }
    }
    if (document.getElementById('modalOverlay').classList.contains('show') && currentModal) {
        openModal(currentModal.expert, currentModal.dateStr);
    }
});

// ============================================================
//  关闭模态框
// ============================================================

function closeModal() {
    document.getElementById('modalOverlay').classList.remove('show');
    document.getElementById('bookForm').classList.remove('show');
    currentModal = null;
}

document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
document.getElementById('modalOverlay').addEventListener('click', function(e) {
    if (e.target === this) closeModal();
});
document.addEventListener('keydown', function(e) {
    if (e.key === 'Escape' && document.getElementById('modalOverlay').classList.contains('show')) {
        closeModal();
    }
});

// ============================================================
//  初始化
// ============================================================

// 启动时加载数据
loadSchedule();

// 默认非管理员
isAdmin = false;
adminSwitch.classList.remove('active');
modeBadge.textContent = '普通用户 (只读+预约)';
modeBadge.className = 'badge';
console.log('📅 系统已启动，数据存储在 supabaseClient。管理员密码: admin123');