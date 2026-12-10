using System;
using System.Drawing;
using System.Windows.Forms;

namespace SystemLab
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new MainWindow());
        }
    }

    static class Ui
    {
        public static readonly Color Ink = Color.FromArgb(24, 43, 60);
        public static readonly Color Teal = Color.FromArgb(0, 103, 105);
        public static readonly Color Muted = Color.FromArgb(74, 94, 110);
        public static readonly Color Paper = Color.FromArgb(246, 248, 250);

        public static Label Label(string text, int size, bool bold)
        {
            return new Label { Text = text, AutoSize = true, ForeColor = Ink,
                Font = new Font("Segoe UI", size, bold ? FontStyle.Bold : FontStyle.Regular),
                Anchor = AnchorStyles.Left, Margin = new Padding(0, 3, 8, 3) };
        }

        public static TableLayoutPanel Layout(params int[] heights)
        {
            var box = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 1,
                RowCount = heights.Length, Margin = Padding.Empty };
            box.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
            foreach (int h in heights)
                box.RowStyles.Add(h == 0 ? new RowStyle(SizeType.Percent, 100) : new RowStyle(SizeType.Absolute, h));
            return box;
        }

        public static DataGridView Grid(params string[] columns)
        {
            var grid = new DataGridView { Dock = DockStyle.Fill, ReadOnly = true,
                AllowUserToAddRows = false, AllowUserToDeleteRows = false, AllowUserToResizeRows = false,
                RowHeadersVisible = false, MultiSelect = false, BackgroundColor = Color.White,
                BorderStyle = BorderStyle.None, CellBorderStyle = DataGridViewCellBorderStyle.SingleHorizontal,
                GridColor = Color.FromArgb(225, 231, 235), SelectionMode = DataGridViewSelectionMode.FullRowSelect,
                EnableHeadersVisualStyles = false, AutoSizeColumnsMode = DataGridViewAutoSizeColumnsMode.Fill,
                ColumnHeadersHeight = 34, Margin = Padding.Empty };
            grid.DefaultCellStyle.ForeColor = Ink;
            grid.DefaultCellStyle.SelectionBackColor = Color.FromArgb(209, 237, 231);
            grid.DefaultCellStyle.SelectionForeColor = Ink;
            grid.DefaultCellStyle.Padding = new Padding(6, 0, 2, 0);
            grid.ColumnHeadersDefaultCellStyle.BackColor = Color.FromArgb(229, 236, 240);
            grid.ColumnHeadersDefaultCellStyle.ForeColor = Ink;
            grid.ColumnHeadersDefaultCellStyle.Padding = grid.DefaultCellStyle.Padding;
            grid.RowTemplate.Height = 29;
            foreach (string title in columns)
            {
                int index = grid.Columns.Add("c" + grid.Columns.Count, title);
                grid.Columns[index].SortMode = DataGridViewColumnSortMode.NotSortable;
            }
            return grid;
        }
    }

    sealed class MainWindow : Form
    {
        public MainWindow()
        {
            Text = "SystemLab — жүйелік утилита";
            Font = new Font("Segoe UI", 10);
            ClientSize = new Size(900, 640);
            MinimumSize = new Size(750, 570);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Ui.Paper;
            var layout = Ui.Layout(75, 0);
            Controls.Add(layout);
            var header = new FlowLayoutPanel { Dock = DockStyle.Fill, BackColor = Ui.Ink,
                Padding = new Padding(20, 12, 0, 0), Margin = Padding.Empty, WrapContents = false };
            var brand = Ui.Label("SystemLab", 22, true);
            brand.ForeColor = Color.White;
            var subtitle = Ui.Label("Жүйелік утилита", 11, false);
            subtitle.ForeColor = Color.FromArgb(178, 222, 219);
            header.Controls.AddRange(new Control[] { brand, subtitle });
            layout.Controls.Add(header, 0, 0);
            var tabs = new TabControl { Dock = DockStyle.Fill, Padding = new Point(18, 6),
                Margin = new Padding(14) };
            var keyboard = new KeyboardPage();
            var processes = new ProcessPage();
            var keyTab = new TabPage("Пернетақта") { Padding = new Padding(15), BackColor = Ui.Paper };
            var procTab = new TabPage("Процестер") { Padding = new Padding(15), BackColor = Ui.Paper };
            keyTab.Controls.Add(keyboard);
            procTab.Controls.Add(processes);
            tabs.TabPages.Add(keyTab);
            tabs.TabPages.Add(procTab);
            layout.Controls.Add(tabs, 0, 1);
            Shown += delegate { keyboard.FocusCapture(); };
            tabs.SelectedIndexChanged += delegate {
                processes.SetMonitoring(tabs.SelectedTab == procTab);
                if (tabs.SelectedTab == keyTab) keyboard.FocusCapture();
            };
        }
    }
}
