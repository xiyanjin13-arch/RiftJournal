using System;
using System.IO;
using System.Text;
using System.Collections.Generic;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly:System.Reflection.AssemblyTitle("峡谷手记")]
[assembly:System.Reflection.AssemblyProduct("峡谷手记 · Rift Journal")]
[assembly:System.Reflection.AssemblyVersion("1.3.0.0")]

namespace RiftJournal {
    static class Program {
        [DllImport("user32.dll")] static extern bool SetProcessDpiAwarenessContext(IntPtr value);
        [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
        [STAThread] public static int Main() {
            try { SetProcessDpiAwarenessContext(new IntPtr(-4)); } catch { try { SetProcessDPIAware(); } catch {} }
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            bool owner;
#if VERIFY
            string guard = @"Local\RiftJournal.Verify.1";
#else
            string guard = @"Local\RiftJournal.Personal.1";
#endif
            using(var mutex = new Mutex(true,guard,out owner)){
                if(!owner) {
                    foreach (var p in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName)){
                        if(p.Id!=Process.GetCurrentProcess().Id && p.MainWindowHandle!=IntPtr.Zero && p.MainWindowTitle.StartsWith("峡谷手记")){
                            if(IsIconic(p.MainWindowHandle)) ShowWindow(p.MainWindowHandle,9);
                            SetForegroundWindow(p.MainWindowHandle);return 0;
                        }
                    }
                    return 0;
                }
                try { Application.Run(new Shell()); }
                catch(Exception ex) { Shell.Failure("启动失败",ex); return 1; }
            }
            return Environment.ExitCode;
        }
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr handle);
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr handle);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr handle,int n);
    }

    partial class Shell : Form {
        const string HostName="app.riftjournal.test";
        const string Page="https://"+HostName+"/index.html";
        readonly string folder=AppDomain.CurrentDomain.BaseDirectory;
        readonly string profile;
        readonly WebView2 view;
        readonly BlockingCollection<string> incoming=new BlockingCollection<string>();
        readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=68000000,RecursionLimit=80};
        readonly Label loading;
        Process worker;
        volatile bool stopping=false;
        bool workerFailed=false;
        [DllImport("dwmapi.dll")] static extern int DwmSetWindowAttribute(IntPtr hwnd,int attr,ref int val,int length);
        [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr handle,out RECT r);
        [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr handle,IntPtr dc,uint flags);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr handle);
        [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr handle);
        [StructLayout(LayoutKind.Sequential)] struct RECT {internal int l,t,r,b;}

        public Shell(){
#if VERIFY
            profile=Environment.GetEnvironmentVariable("RIFT_TEST_HOME");
            ShowInTaskbar=false; Opacity=0.01;
#else
            profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"RiftJournal");
#endif
            Directory.CreateDirectory(profile);
            Text="峡谷手记  ·  英雄联盟个人复盘";
            StartPosition=FormStartPosition.CenterScreen;
            BackColor=Color.FromArgb(12,17,26);
            ForeColor=Color.White;
            Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            Size area=Screen.PrimaryScreen.WorkingArea.Size;
            float factor;
            using(Graphics g=CreateGraphics())factor=g.DpiX/96f;
            var mw=Math.Min((int)(878*factor),area.Width);
            var mh=Math.Min((int)(602*factor),area.Height);
            MinimumSize=new Size(mw,mh);
            Size=new Size(Math.Min((int)(1390*factor),Math.Max(mw,area.Width-54)),Math.Min((int)(930*factor),Math.Max(mh,area.Height-50)));
            if(area.Width/factor<1260 || area.Height/factor<810)WindowState=FormWindowState.Maximized;
            loading=new Label {Text="正在打开峡谷手记…",Dock=DockStyle.Fill,ForeColor=Color.FromArgb(160,207,193),TextAlign=ContentAlignment.MiddleCenter,Font=new Font("Microsoft YaHei UI",12)};
            view=new WebView2 {Dock=DockStyle.Fill,DefaultBackgroundColor=BackColor,AllowExternalDrop=true};
            Controls.Add(view);Controls.Add(loading);
            int dark=1;
            try { DwmSetWindowAttribute(Handle,20,ref dark,4); } catch {}
            Shown+=Initialize;
            FormClosing+=OnClose;
        }
        internal static void Failure(string caption,Exception ex){
#if VERIFY
            var target=Environment.GetEnvironmentVariable("RIFT_TEST_HOME");
            if(target!=null)File.WriteAllText(Path.Combine(target,"failure.txt"),caption+"\n"+ex.ToString());
            Environment.ExitCode=2;
#else
            string note=ex is WebView2RuntimeNotFoundException ?
              "没有找到 Microsoft Edge WebView2 运行时。请从微软官网下载 Evergreen x64 运行时，再打开峡谷手记。" :
              "请确认软件文件完整、本机有可用磁盘空间且数据目录可写。\n\n错误类型："+ex.GetType().Name;
            MessageBox.Show(note,caption,MessageBoxButtons.OK,MessageBoxIcon.Warning);
#endif
        }
        async void Initialize(object sender,EventArgs evt){
            try{
                StartBackend();
                string cache=Path.Combine(profile,"WebView");
                var env=await CoreWebView2Environment.CreateAsync(null,cache);
                if(stopping)return;
                await view.EnsureCoreWebView2Async(env);
                var core=view.CoreWebView2;
                core.SetVirtualHostNameToFolderMapping(HostName,Path.Combine(folder,"web"),CoreWebView2HostResourceAccessKind.DenyCors);
                var opts=core.Settings;
                opts.AreDevToolsEnabled=false;opts.IsStatusBarEnabled=false;
                opts.AreDefaultContextMenusEnabled=false;opts.IsZoomControlEnabled=false;
                opts.AreBrowserAcceleratorKeysEnabled=false;opts.IsWebMessageEnabled=true;
                opts.AreHostObjectsAllowed=false;opts.IsPasswordAutosaveEnabled=false;opts.IsGeneralAutofillEnabled=false;
                core.NewWindowRequested+=(s,e)=>{e.Handled=true;};
                core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
                core.NavigationStarting+=(s,e)=>{if(e.Uri!=Page)e.Cancel=true;};
                core.DownloadStarting+=(s,e)=>{e.Cancel=true;};
                core.WebMessageReceived+=Message;
                core.NavigationCompleted+=(s,e)=>{
                    if(!e.IsSuccess){loading.Text="无法载入本地界面，请重新打开软件。";return;}
                    loading.Visible=false;view.Focus();
#if VERIFY
                    Verify();
#endif
                };
                core.Navigate(Page);
            }catch(Exception ex){if(!stopping){Failure("峡谷手记 · 启动失败",ex);Close();}}
        }
        void StartBackend(){
            string data=Path.Combine(profile,"data");
            Directory.CreateDirectory(data);
            var pi=new ProcessStartInfo(Path.Combine(folder,"runtime","python.exe")){
                Arguments="-I -B -X utf8 -u \""+Path.Combine(folder,"engine","main.py")+"\" \""+data+"\"",
                WorkingDirectory=folder,UseShellExecute=false,CreateNoWindow=true,
                RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
                StandardOutputEncoding=new UTF8Encoding(false),StandardErrorEncoding=new UTF8Encoding(false)
            };
            worker=new Process{StartInfo=pi};
            worker.Start();
            worker.ErrorDataReceived+=(s,e)=>{};
            worker.BeginErrorReadLine();
            Task.Factory.StartNew(delegate{
                try {
                    var stream=new StreamWriter(worker.StandardInput.BaseStream,new UTF8Encoding(false),32768);
                    stream.NewLine="\n";stream.AutoFlush=true;
                    foreach(var line in incoming.GetConsumingEnumerable())stream.WriteLine(line);
                    stream.Close();
                }catch{BackendLost();}
            },TaskCreationOptions.LongRunning);
            Task.Factory.StartNew(delegate{
                try {
                    for(;;){
                        var line=worker.StandardOutput.ReadLine();
                        if(line==null)break;
                        string payload=line;
                        if(stopping)return;
                        BeginInvoke((Action)(()=>Reply(payload)));
                    }
                }catch{}
                BackendLost();
            },TaskCreationOptions.LongRunning);
        }
        void BackendLost(){
            if(stopping||IsDisposed)return;
            try{ BeginInvoke((Action)delegate{
                if(stopping||workerFailed)return;
                workerFailed=true;
                loading.Text="本机数据引擎意外中止，请关闭后重新打开峡谷手记。";
                loading.Visible=true;loading.BringToFront();
#if VERIFY
                Failure("数据引擎中止",new Exception("worker "+worker.ExitCode)); Close();
#endif
            }); }catch{}
        }
        void Reply(string payload){
            if(!stopping&&view.CoreWebView2!=null)view.CoreWebView2.PostWebMessageAsJson(payload);
        }
        void Result(int id,object value){Reply(json.Serialize(new {id=id,ok=true,value=value}));}
        void Error(int id,string message){Reply(json.Serialize(new {id=id,ok=false,error=message}));}

        async void Message(object sender,CoreWebView2WebMessageReceivedEventArgs ev){
            if(stopping||ev.Source!=Page)return;
            int id=0;
            try{
                var raw=ev.WebMessageAsJson;
                if(raw.Length>67108864){Error(0,"单次数据过大，请分批导入");return;}
                // Only file dialogs and intentional window captures are handled by this native layer.
                if(raw.IndexOf("\"saveFile\"",StringComparison.Ordinal)<0 && raw.IndexOf("\"capture\"",StringComparison.Ordinal)<0){incoming.Add(raw);return;}
                var req=json.Deserialize<Dictionary<string,object>>(raw);
                id=Convert.ToInt32(req["id"]);
                var op=(string)req["op"];
                if(op=="saveFile"){
                    var args=(Dictionary<string,object>)req["args"];
                    var csv=(string)args["kind"]=="csv";
                    await Task.Yield();
                    using(var dialog=new SaveFileDialog()){
                        dialog.Filter=csv?"CSV 表格|*.csv":"JSON 备份|*.json";
                        dialog.DefaultExt=csv?"csv":"json";dialog.AddExtension=true;dialog.OverwritePrompt=true;
                        dialog.FileName="峡谷手记-"+(csv?"战绩":"备份")+"-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+ (csv?".csv":".json");
                        if(dialog.ShowDialog(this)!=DialogResult.OK){Result(id,false);return;}
                        if(!Path.GetExtension(dialog.FileName).Equals(csv?".csv":".json",StringComparison.OrdinalIgnoreCase)){Error(id,"文件扩展名错误");return;}
                        File.WriteAllText(dialog.FileName,(string)args["text"],new UTF8Encoding(false));
                        Result(id,true);
                    }
                }else if(op=="capture"){
                    var snap=await Task.Run(()=>ReadAkari());
                    if(String.IsNullOrEmpty(snap))Error(id,"没有找到可读取的 Akari 窗口。请将主窗口还原并打开个人战绩，或粘贴截图。");
                    else Result(id,snap);
                }else incoming.Add(raw);
            }catch(Exception){Error(id,"本机操作未完成，请检查文件或窗口后重试。");}
        }

        static string ReadAkari(){
            IntPtr selected=IntPtr.Zero;long area=0;int width=0,height=0;
            foreach(var name in new[]{"LeagueAkari","League Akari","league-akari"}){
                foreach(var app in Process.GetProcessesByName(name))using(app){
                    try{
                        var hwnd=app.MainWindowHandle;
                        if(hwnd==IntPtr.Zero||!IsWindowVisible(hwnd)||IsIconic(hwnd))continue;
                        if(app.MainWindowTitle.IndexOf("Akari",StringComparison.OrdinalIgnoreCase)<0)continue;
                        RECT r;if(!GetWindowRect(hwnd,out r))continue;
                        int w=r.r-r.l,h=r.b-r.t;
                        if(w<320||h<180||(long)w*h>24000000)continue;
                        if((long)w*h>area){selected=hwnd;width=w;height=h;area=(long)w*h;}
                    }catch{}
                }
            }
            if(selected==IntPtr.Zero)return null;
            using(var bmp=new Bitmap(width,height,PixelFormat.Format24bppRgb)){
                using(var g=Graphics.FromImage(bmp)){
                    IntPtr dc=g.GetHdc();
                    try{if(!PrintWindow(selected,dc,2))return null;}
                    finally{g.ReleaseHdc(dc);}
                }
                int bright=0;
                for(int x=4;x<width;x+=29)for(int y=4;y<height;y+=29)if(bmp.GetPixel(x,y).GetBrightness()>.31)bright++;
                if(bright<3)return null;
                using(var ms=new MemoryStream()){
                    bmp.Save(ms,ImageFormat.Png);
                    if(ms.Length>22000000)return null;
                    return Convert.ToBase64String(ms.ToArray());
                }
            }
        }
        void OnClose(object s,FormClosingEventArgs e){
            stopping=true;incoming.CompleteAdding();
            try{if(view!=null)view.Dispose();}catch{}
            try{if(worker!=null){worker.WaitForExit(900);worker.Dispose();}}catch{}
        }
    }
}
