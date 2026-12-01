import { test, expect } from './fixtures';
import { TEST_PASSWORD } from '../helpers';

for (const [role, email] of [['admin','admin@example.test'],['employee','outreach@example.test']]) {
  test(`${role} workspace fits phones, tablets and desktops`, async ({page}) => {
    test.setTimeout(180000);
    await page.request.post('/api/auth/login',{data:{email,password:TEST_PASSWORD}});
    const routes=role==='admin'?['overview','reports','team','settings','jobs','uploads','exports','passwords','notifications','outcomes','active-team-members','overdue-reports','mail']:['overview','reports','reports/new','settings','jobs','exports','passwords','notifications','outcomes','mail'];
    const problems: unknown[]=[];
    for(const width of [320,390,540,768,810,1024,1280,1440,1920]) {
      await page.setViewportSize({width,height:900});
      for(const route of routes) {
        await page.goto('/'+route);
        await expect(page.locator('main')).toBeVisible();
        await expect(page.locator('.skeleton')).toHaveCount(0);
        const overflow=await page.evaluate(()=>{
          if(document.documentElement.scrollWidth<=innerWidth+1)return null;
          return {width:innerWidth,scroll:document.documentElement.scrollWidth,elements:Array.from(document.querySelectorAll('main *, .topbar *')).filter(node=>{const rect=node.getBoundingClientRect();return rect.width>0 && rect.right>innerWidth+2 && !node.closest('.table-scroll, .calling-chart-scroll, .filter-select-menu');}).slice(0,10).map(node=>({tag:node.tagName,class:node.className,right:node.getBoundingClientRect().right}))};
        });
        if(width===390 && ['overview','settings','reports'].includes(route)) await page.screenshot({path:`test-results/${role}-${route}-phone.png`,fullPage:true});
        if(overflow)problems.push({route,...overflow});
      }
    }
    console.log(JSON.stringify(problems));
    expect(problems).toEqual([]);
    await page.setViewportSize({width:390,height:844});await page.goto('/settings');await expect(page.locator('main')).toBeVisible();
    await page.getByRole('button',{name:'Open navigation',exact:true}).click();await expect(page.locator('.sidebar.open')).toBeVisible();
    await page.screenshot({path:`test-results/${role}-mobile-navigation.png`});
  });
}

test('LinkedIn and Upwork form controls remain visible inside compact panels',async({page})=>{
  await page.request.post('/api/auth/login',{data:{email:'outreach@example.test',password:TEST_PASSWORD}});
  await page.goto('/reports/new');
  await page.getByRole('button',{name:'Custom activity',exact:true}).click();
  const activity=page.locator('.activity[open]').first();
  for(const width of [320,390,540,768,810,1024,1280,1440]){
    await page.setViewportSize({width,height:1000});
    for(const category of ['LinkedIn','Upwork']){
      await activity.getByRole('group',{name:'Activity category'}).getByRole('button',{name:category,exact:true}).click();
      if(category==='LinkedIn')await activity.getByRole('button',{name:/Lead Tracker/}).click();
      await expect.poll(async()=>activity.evaluate(node=>{
        const edge=node.getBoundingClientRect();
        return Array.from(node.querySelectorAll('input, textarea, select')).filter(input=>{
          const rect=input.getBoundingClientRect();return rect.width>0&&(rect.left<edge.left-1||rect.right>edge.right+1);
        }).map(input=>input.outerHTML.slice(0,100));
      })).toEqual([]);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:'test-results/employee-upwork-phone.png',fullPage:true});
});
